#ifndef CINDER_RUNTIME_H
#define CINDER_RUNTIME_H

#include <stddef.h>
#include <stdint.h>

#define CINDER_STAGE_WIDTH 480
#define CINDER_STAGE_HEIGHT 360
#define CINDER_MAX_SPRITES 64
#define CINDER_MAX_CUBES 32

typedef struct {
    double x;
    double y;
    double direction;
    uint8_t red;
    uint8_t green;
    uint8_t blue;
    int visible;
} CinderSprite;

typedef struct {
    double x;
    double y;
    double z;
    double rotation_x;
    double rotation_y;
    double rotation_z;
    uint8_t red;
    uint8_t green;
    uint8_t blue;
    int visible;
} CinderCube;

typedef struct {
    CinderSprite sprites[CINDER_MAX_SPRITES];
    size_t sprite_count;
    CinderCube cubes[CINDER_MAX_CUBES];
    size_t cube_count;
    uint8_t pixels[CINDER_STAGE_WIDTH * CINDER_STAGE_HEIGHT * 4];
} CinderStage;

void cinder_stage_init(CinderStage *stage);
int cinder_stage_add_sprite(CinderStage *stage, double x, double y, uint8_t red, uint8_t green, uint8_t blue);
void cinder_sprite_move_steps(CinderSprite *sprite, double steps);
void cinder_sprite_set_position(CinderSprite *sprite, double x, double y);
void cinder_sprite_turn(CinderSprite *sprite, double degrees);
int cinder_stage_add_cube(CinderStage *stage, double x, double y, double z, uint8_t red, uint8_t green, uint8_t blue);
void cinder_cube_set_position(CinderCube *cube, double x, double y, double z);
void cinder_cube_rotate(CinderCube *cube, double x, double y, double z);
void cinder_stage_render(CinderStage *stage);
const uint8_t *cinder_stage_pixels(const CinderStage *stage, size_t *length);
void *cinder_runtime_create(void);
void cinder_runtime_destroy(void *runtime);
int cinder_runtime_add_sprite(void *runtime, double x, double y, uint8_t red, uint8_t green, uint8_t blue);
int cinder_runtime_add_cube(void *runtime, double x, double y, double z, uint8_t red, uint8_t green, uint8_t blue);
void cinder_runtime_move_sprite(void *runtime, int sprite_index, double steps);
void cinder_runtime_set_sprite_position(void *runtime, int sprite_index, double x, double y);
void cinder_runtime_turn_sprite(void *runtime, int sprite_index, double degrees);
void cinder_runtime_set_cube_position(void *runtime, int cube_index, double x, double y, double z);
void cinder_runtime_rotate_cube(void *runtime, int cube_index, double x, double y, double z);
void cinder_runtime_render(void *runtime);
const uint8_t *cinder_runtime_pixels(const void *runtime, size_t *length);

#endif
