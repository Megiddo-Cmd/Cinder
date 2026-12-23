#ifndef CINDERGL_H
#define CINDERGL_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CINDERGL_BACKEND_CANVAS2D 0
#define CINDERGL_BACKEND_OPENGL 1
#define CINDERGL_BACKEND_VULKAN 2

#define CINDERGL_ROTATION_ALL_AROUND 0
#define CINDERGL_ROTATION_LEFT_RIGHT 1
#define CINDERGL_ROTATION_NONE 2
#define CINDERGL_EFFECT_COLOR 0
#define CINDERGL_EFFECT_GHOST 1
#define CINDERGL_EFFECT_BRIGHTNESS 2

/* Scratch stage coordinates: origin at center, positive Y upward. */
void CinderGL_Init(void);
void CinderGL_SetBackend(int backend);
void CinderGL_DrawSprite(const char *sprite, int x, int y, int size);
void CinderGL_SetSpritePosition(const char *sprite, int x, int y);
void CinderGL_MoveSprite(const char *sprite, int steps);
void CinderGL_SetSpriteX(const char *sprite, int x);
void CinderGL_SetSpriteY(const char *sprite, int y);
void CinderGL_ChangeSpriteX(const char *sprite, int delta);
void CinderGL_ChangeSpriteY(const char *sprite, int delta);
void CinderGL_SetSpriteDirection(const char *sprite, int direction);
void CinderGL_TurnSprite(const char *sprite, int degrees);
void CinderGL_SetSpriteRotationStyle(const char *sprite, int style);
void CinderGL_SetSpriteCostume(const char *sprite, int costume);
void CinderGL_NextSpriteCostume(const char *sprite);
void CinderGL_PreviousSpriteCostume(const char *sprite);
void CinderGL_SetSpriteVisible(const char *sprite, int visible);
void CinderGL_SetSpriteSize(const char *sprite, int size);
void CinderGL_ChangeSpriteSize(const char *sprite, int delta);
void CinderGL_SetSpriteEffect(const char *sprite, int effect, int value);
void CinderGL_ClearSpriteEffects(const char *sprite);
void CinderGL_BringSpriteToFront(const char *sprite);
void CinderGL_SendSpriteToBack(const char *sprite);
void CinderGL_SetBackdrop(int backdrop);
void CinderGL_SetBackdropByName(const char *backdrop);
void CinderGL_NextBackdrop(void);
void CinderGL_PreviousBackdrop(void);

/* Native software-renderer API. Texture input is tightly or explicitly row-strided
 * RGBA8 and is copied during registration; the caller may release it immediately.
 * Sprite costume and backdrop indices are 1-based. Returns 1 on success. */
int CinderGL_SetFramebuffer(uint8_t *rgba, size_t byteCount, int width, int height, int stride);
/* The framebuffer is caller-owned until replaced. If unset, the renderer creates
 * a 480x360 buffer. The returned pointer remains valid until the next replacement. */
const uint8_t *CinderGL_GetFramebuffer(int *width, int *height, int *stride);
int CinderGL_RegisterSpriteTexture(const char *sprite, int costume, int width, int height,
    const uint8_t *rgba, int stride);
int CinderGL_RegisterBackdropTexture(int backdrop, const char *name, int width, int height,
    const uint8_t *rgba, int stride);
void CinderGL_ClearTextures(void);
void CinderGL_Render(void);

#ifdef __cplusplus
}
#endif

#endif
