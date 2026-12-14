#include "cinder_runtime.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

#define CINDER_PI 3.14159265358979323846

static void set_rgb_pixel(CinderStage *stage, int x, int y, uint8_t red, uint8_t green, uint8_t blue)
{
    size_t offset;

    if (x < 0 || x >= CINDER_STAGE_WIDTH || y < 0 || y >= CINDER_STAGE_HEIGHT) {
        return;
    }

    offset = ((size_t)y * CINDER_STAGE_WIDTH + (size_t)x) * 4;
    stage->pixels[offset] = red;
    stage->pixels[offset + 1] = green;
    stage->pixels[offset + 2] = blue;
    stage->pixels[offset + 3] = 255;
}

static void set_pixel(CinderStage *stage, int x, int y, const CinderSprite *sprite)
{
    set_rgb_pixel(stage, x, y, sprite->red, sprite->green, sprite->blue);
}

static double edge(double ax, double ay, double bx, double by, double px, double py)
{
    return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
}

static void draw_sprite(CinderStage *stage, const CinderSprite *sprite)
{
    double radians;
    double points[3][2];
    double min_x;
    double max_x;
    double min_y;
    double max_y;
    int left;
    int right;
    int top;
    int bottom;
    int x;
    int y;

    if (!sprite->visible) {
        return;
    }

    radians = sprite->direction * CINDER_PI / 180.0;
    points[0][0] = sprite->x + sin(radians) * 12.0;
    points[0][1] = sprite->y + cos(radians) * 12.0;
    points[1][0] = sprite->x - sin(radians) * 7.0 + cos(radians) * 8.0;
    points[1][1] = sprite->y - cos(radians) * 7.0 - sin(radians) * 8.0;
    points[2][0] = sprite->x - sin(radians) * 7.0 - cos(radians) * 8.0;
    points[2][1] = sprite->y - cos(radians) * 7.0 + sin(radians) * 8.0;

    min_x = fmin(points[0][0], fmin(points[1][0], points[2][0]));
    max_x = fmax(points[0][0], fmax(points[1][0], points[2][0]));
    min_y = fmin(points[0][1], fmin(points[1][1], points[2][1]));
    max_y = fmax(points[0][1], fmax(points[1][1], points[2][1]));
    left = (int)floor(min_x + CINDER_STAGE_WIDTH / 2.0);
    right = (int)ceil(max_x + CINDER_STAGE_WIDTH / 2.0);
    top = (int)floor(CINDER_STAGE_HEIGHT / 2.0 - max_y);
    bottom = (int)ceil(CINDER_STAGE_HEIGHT / 2.0 - min_y);

    for (y = top; y <= bottom; ++y) {
        for (x = left; x <= right; ++x) {
            double px = x - CINDER_STAGE_WIDTH / 2.0 + 0.5;
            double py = CINDER_STAGE_HEIGHT / 2.0 - y - 0.5;
            double first = edge(points[0][0], points[0][1], points[1][0], points[1][1], px, py);
            double second = edge(points[1][0], points[1][1], points[2][0], points[2][1], px, py);
            double third = edge(points[2][0], points[2][1], points[0][0], points[0][1], px, py);

            if ((first >= 0.0 && second >= 0.0 && third >= 0.0) ||
                (first <= 0.0 && second <= 0.0 && third <= 0.0)) {
                set_pixel(stage, x, y, sprite);
            }
        }
    }
}

static int project_cube_vertex(const CinderCube *cube, double vx, double vy, double vz, int *screen_x, int *screen_y)
{
    double rx = cube->rotation_x * CINDER_PI / 180.0;
    double ry = cube->rotation_y * CINDER_PI / 180.0;
    double rz = cube->rotation_z * CINDER_PI / 180.0;
    double cos_x = cos(rx);
    double sin_x = sin(rx);
    double cos_y = cos(ry);
    double sin_y = sin(ry);
    double cos_z = cos(rz);
    double sin_z = sin(rz);
    double x1 = vx;
    double y1 = vy * cos_x - vz * sin_x;
    double z1 = vy * sin_x + vz * cos_x;
    double x2 = x1 * cos_y + z1 * sin_y;
    double z2 = -x1 * sin_y + z1 * cos_y;
    double x3 = x2 * cos_z - y1 * sin_z + cube->x;
    double y3 = x2 * sin_z + y1 * cos_z + cube->y;
    double depth = 260.0 + z2 + cube->z;
    double scale;

    if (!isfinite(x3) || !isfinite(y3) || !isfinite(depth) || depth < 16.0) {
        return 0;
    }
    scale = 180.0 / depth;
    x3 = CINDER_STAGE_WIDTH / 2.0 + x3 * scale;
    y3 = CINDER_STAGE_HEIGHT / 2.0 - y3 * scale;
    if (!isfinite(x3) || !isfinite(y3)) {
        return 0;
    }
    if (x3 < -2048.0) x3 = -2048.0;
    if (x3 > 2048.0) x3 = 2048.0;
    if (y3 < -2048.0) y3 = -2048.0;
    if (y3 > 2048.0) y3 = 2048.0;
    *screen_x = (int)lround(x3);
    *screen_y = (int)lround(y3);
    return 1;
}

static void draw_line(CinderStage *stage, int x0, int y0, int x1, int y1, const CinderCube *cube)
{
    int dx = abs(x1 - x0);
    int sx = x0 < x1 ? 1 : -1;
    int dy = -abs(y1 - y0);
    int sy = y0 < y1 ? 1 : -1;
    int error = dx + dy;

    for (;;) {
        set_rgb_pixel(stage, x0, y0, cube->red, cube->green, cube->blue);
        if (x0 == x1 && y0 == y1) {
            break;
        }
        {
            int twice_error = 2 * error;
            if (twice_error >= dy) {
                error += dy;
                x0 += sx;
            }
            if (twice_error <= dx) {
                error += dx;
                y0 += sy;
            }
        }
    }
}

static void draw_cube(CinderStage *stage, const CinderCube *cube)
{
    static const int edges[12][2] = {
        {0, 1}, {1, 3}, {3, 2}, {2, 0},
        {4, 5}, {5, 7}, {7, 6}, {6, 4},
        {0, 4}, {1, 5}, {2, 6}, {3, 7}
    };
    static const double vertices[8][3] = {
        {-18, -18, -18}, {18, -18, -18}, {-18, 18, -18}, {18, 18, -18},
        {-18, -18, 18}, {18, -18, 18}, {-18, 18, 18}, {18, 18, 18}
    };
    int projected[8][2];
    int valid[8];
    size_t index;

    if (!cube->visible) {
        return;
    }
    for (index = 0; index < 8; ++index) {
        valid[index] = project_cube_vertex(
            cube, vertices[index][0], vertices[index][1], vertices[index][2],
            &projected[index][0], &projected[index][1]
        );
    }
    for (index = 0; index < 12; ++index) {
        int first = edges[index][0];
        int second = edges[index][1];
        if (valid[first] && valid[second]) {
            draw_line(
                stage,
                projected[first][0], projected[first][1],
                projected[second][0], projected[second][1],
                cube
            );
        }
    }
}

void cinder_stage_init(CinderStage *stage)
{
    size_t pixel;

    if (stage == NULL) {
        return;
    }
    memset(stage, 0, sizeof(*stage));
    for (pixel = 0; pixel < CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT; ++pixel) {
        stage->pixels[pixel * 4] = 255;
        stage->pixels[pixel * 4 + 1] = 255;
        stage->pixels[pixel * 4 + 2] = 255;
        stage->pixels[pixel * 4 + 3] = 255;
    }
}

int cinder_stage_add_sprite(CinderStage *stage, double x, double y, uint8_t red, uint8_t green, uint8_t blue)
{
    CinderSprite *sprite;

    if (stage == NULL || stage->sprite_count >= CINDER_MAX_SPRITES) {
        return -1;
    }
    sprite = &stage->sprites[stage->sprite_count++];
    sprite->x = x;
    sprite->y = y;
    sprite->direction = 90.0;
    sprite->red = red;
    sprite->green = green;
    sprite->blue = blue;
    sprite->visible = 1;
    return (int)(stage->sprite_count - 1);
}

void cinder_sprite_move_steps(CinderSprite *sprite, double steps)
{
    double radians;

    if (sprite == NULL) {
        return;
    }
    radians = sprite->direction * CINDER_PI / 180.0;
    sprite->x += sin(radians) * steps;
    sprite->y += cos(radians) * steps;
}

void cinder_sprite_set_position(CinderSprite *sprite, double x, double y)
{
    if (sprite == NULL) {
        return;
    }
    sprite->x = x;
    sprite->y = y;
}

void cinder_sprite_turn(CinderSprite *sprite, double degrees)
{
    if (sprite == NULL) {
        return;
    }
    sprite->direction = fmod(sprite->direction + degrees, 360.0);
}

int cinder_stage_add_cube(CinderStage *stage, double x, double y, double z, uint8_t red, uint8_t green, uint8_t blue)
{
    CinderCube *cube;

    if (stage == NULL || stage->cube_count >= CINDER_MAX_CUBES) {
        return -1;
    }
    cube = &stage->cubes[stage->cube_count++];
    cube->x = x;
    cube->y = y;
    cube->z = z;
    cube->rotation_x = 0;
    cube->rotation_y = 0;
    cube->rotation_z = 0;
    cube->red = red;
    cube->green = green;
    cube->blue = blue;
    cube->visible = 1;
    return (int)(stage->cube_count - 1);
}

void cinder_cube_set_position(CinderCube *cube, double x, double y, double z)
{
    if (cube == NULL) {
        return;
    }
    cube->x = x;
    cube->y = y;
    cube->z = z;
}

void cinder_cube_rotate(CinderCube *cube, double x, double y, double z)
{
    if (cube == NULL) {
        return;
    }
    cube->rotation_x = fmod(cube->rotation_x + x, 360.0);
    cube->rotation_y = fmod(cube->rotation_y + y, 360.0);
    cube->rotation_z = fmod(cube->rotation_z + z, 360.0);
}

void cinder_stage_render(CinderStage *stage)
{
    size_t pixel;
    size_t index;

    if (stage == NULL) {
        return;
    }
    for (pixel = 0; pixel < CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT; ++pixel) {
        stage->pixels[pixel * 4] = 255;
        stage->pixels[pixel * 4 + 1] = 255;
        stage->pixels[pixel * 4 + 2] = 255;
        stage->pixels[pixel * 4 + 3] = 255;
    }
    for (index = 0; index < stage->sprite_count; ++index) {
        draw_sprite(stage, &stage->sprites[index]);
    }
    for (index = 0; index < stage->cube_count; ++index) {
        draw_cube(stage, &stage->cubes[index]);
    }
}

const uint8_t *cinder_stage_pixels(const CinderStage *stage, size_t *length)
{
    if (stage == NULL) {
        if (length != NULL) {
            *length = 0;
        }
        return NULL;
    }
    if (length != NULL) {
        *length = sizeof(stage->pixels);
    }
    return stage->pixels;
}

void *cinder_runtime_create(void)
{
    CinderStage *stage = malloc(sizeof(*stage));
    if (stage == NULL) {
        return NULL;
    }
    cinder_stage_init(stage);
    return stage;
}

void cinder_runtime_destroy(void *runtime)
{
    free(runtime);
}

int cinder_runtime_add_sprite(void *runtime, double x, double y, uint8_t red, uint8_t green, uint8_t blue)
{
    return cinder_stage_add_sprite(runtime, x, y, red, green, blue);
}

int cinder_runtime_add_cube(void *runtime, double x, double y, double z, uint8_t red, uint8_t green, uint8_t blue)
{
    return cinder_stage_add_cube(runtime, x, y, z, red, green, blue);
}

void cinder_runtime_move_sprite(void *runtime, int sprite_index, double steps)
{
    CinderStage *stage = runtime;
    if (stage == NULL || sprite_index < 0 || (size_t)sprite_index >= stage->sprite_count) {
        return;
    }
    cinder_sprite_move_steps(&stage->sprites[sprite_index], steps);
}

void cinder_runtime_set_sprite_position(void *runtime, int sprite_index, double x, double y)
{
    CinderStage *stage = runtime;
    if (stage == NULL || sprite_index < 0 || (size_t)sprite_index >= stage->sprite_count) {
        return;
    }
    cinder_sprite_set_position(&stage->sprites[sprite_index], x, y);
}

void cinder_runtime_turn_sprite(void *runtime, int sprite_index, double degrees)
{
    CinderStage *stage = runtime;
    if (stage == NULL || sprite_index < 0 || (size_t)sprite_index >= stage->sprite_count) {
        return;
    }
    cinder_sprite_turn(&stage->sprites[sprite_index], degrees);
}

void cinder_runtime_set_cube_position(void *runtime, int cube_index, double x, double y, double z)
{
    CinderStage *stage = runtime;
    if (stage == NULL || cube_index < 0 || (size_t)cube_index >= stage->cube_count) {
        return;
    }
    cinder_cube_set_position(&stage->cubes[cube_index], x, y, z);
}

void cinder_runtime_rotate_cube(void *runtime, int cube_index, double x, double y, double z)
{
    CinderStage *stage = runtime;
    if (stage == NULL || cube_index < 0 || (size_t)cube_index >= stage->cube_count) {
        return;
    }
    cinder_cube_rotate(&stage->cubes[cube_index], x, y, z);
}

void cinder_runtime_render(void *runtime)
{
    cinder_stage_render(runtime);
}

const uint8_t *cinder_runtime_pixels(const void *runtime, size_t *length)
{
    return cinder_stage_pixels(runtime, length);
}
