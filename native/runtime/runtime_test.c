#include "cinder_runtime.h"

#include <assert.h>
#include <math.h>

int main(void)
{
    CinderStage stage;
    CinderStage cube_stage;
    CinderSprite *sprite;
    size_t length = 0;
    size_t colored_pixels = 0;
    size_t pixel_index;
    const uint8_t *pixels;
    size_t offset;

    cinder_stage_init(&stage);
    assert(cinder_stage_add_sprite(&stage, 0, 0, 255, 0, 0) == 0);
    sprite = &stage.sprites[0];
    cinder_sprite_move_steps(sprite, 10);
    assert(fabs(sprite->x - 10.0) < 0.0001);
    cinder_sprite_set_position(sprite, 0, 0);
    cinder_sprite_turn(sprite, -90);
    assert(fabs(sprite->direction) < 0.0001 || fabs(sprite->direction - 360.0) < 0.0001);

    cinder_stage_render(&stage);
    pixels = cinder_stage_pixels(&stage, &length);
    assert(pixels != 0);
    assert(length == CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT * 4);
    offset = ((size_t)(CINDER_STAGE_HEIGHT / 2) * CINDER_STAGE_WIDTH + CINDER_STAGE_WIDTH / 2) * 4;
    assert(pixels[offset] == 255);
    assert(pixels[offset + 1] == 0);
    assert(pixels[offset + 2] == 0);

    cinder_stage_init(&cube_stage);
    assert(cinder_stage_add_cube(&cube_stage, 0, 0, 0, 0, 0, 255) == 0);
    cinder_cube_set_position(&cube_stage.cubes[0], 10, -5, 0);
    cinder_cube_rotate(&cube_stage.cubes[0], 20, 35, 10);
    cinder_stage_render(&cube_stage);
    pixels = cinder_stage_pixels(&cube_stage, &length);
    assert(length == CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT * 4);
    for (pixel_index = 0; pixel_index < CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT; ++pixel_index) {
        if (pixels[pixel_index * 4 + 2] == 255 && pixels[pixel_index * 4] == 0) {
            ++colored_pixels;
        }
    }
    assert(colored_pixels > 0);
    return 0;
}
