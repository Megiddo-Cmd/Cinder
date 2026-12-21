#ifndef CINDERGL_H
#define CINDERGL_H

#ifdef __cplusplus
extern "C" {
#endif

#define CINDERGL_BACKEND_CANVAS2D 0
#define CINDERGL_BACKEND_OPENGL 1
#define CINDERGL_BACKEND_VULKAN 2

/* Cinder's Scratch-aware stage and sprite bridge.
 * Sprite names refer to current-project sprite targets. Coordinates use Scratch
 * stage units (origin at center, positive Y upward); sprite costume and backdrop
 * numbers are 1-based. These functions are implemented by Cinder's browser/WASM
 * host. SDL.h and raylib.h remain available for their native graphics APIs.
 *
 * The API is intentionally action-oriented and maps to Scratch-like motion,
 * looks, layer, and backdrop operations. It does not provide Scratch event,
 * sensing, clone, or timed glide semantics. */

#define CINDERGL_ROTATION_ALL_AROUND 0
#define CINDERGL_ROTATION_LEFT_RIGHT 1
#define CINDERGL_ROTATION_NONE 2
#define CINDERGL_EFFECT_COLOR 0
#define CINDERGL_EFFECT_GHOST 1
#define CINDERGL_EFFECT_BRIGHTNESS 2

void CinderGL_Init(void);
/* Browser mapping: OPENGL uses WebGL2; VULKAN requests the WebGPU path.
 * Browsers choose their native graphics API; this is not direct Vulkan access. */
void CinderGL_SetBackend(int backend);

/* Motion / 위치·이동 */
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

/* Looks / 모양·표시 */
void CinderGL_SetSpriteCostume(const char *sprite, int costume);
void CinderGL_NextSpriteCostume(const char *sprite);
void CinderGL_PreviousSpriteCostume(const char *sprite);
void CinderGL_SetSpriteVisible(const char *sprite, int visible);
void CinderGL_SetSpriteSize(const char *sprite, int size);
void CinderGL_ChangeSpriteSize(const char *sprite, int delta);
void CinderGL_SetSpriteEffect(const char *sprite, int effect, int value);
void CinderGL_ClearSpriteEffects(const char *sprite);

/* Layers / 레이어 */
void CinderGL_BringSpriteToFront(const char *sprite);
void CinderGL_SendSpriteToBack(const char *sprite);

/* Stage backdrops / 무대 배경 */
void CinderGL_SetBackdrop(int backdrop);
void CinderGL_SetBackdropByName(const char *backdrop);
void CinderGL_NextBackdrop(void);
void CinderGL_PreviousBackdrop(void);

#ifdef __cplusplus
}
#endif

#endif
