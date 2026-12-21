#ifndef CINDERGL_H
#define CINDERGL_H

/* Cinder's Scratch-aware stage bridge.
 * Sprite names refer to current-project sprite targets. Positions use Scratch
 * coordinates (origin at stage center, positive Y upward). Backdrop indices
 * are 1-based, matching Scratch's user-facing costume numbering. These calls
 * are handled by Cinder's browser/WASM host; SDL.h and raylib.h remain available
 * for their native graphics APIs. */
void CinderGL_Init(void);
void CinderGL_DrawSprite(const char *sprite, int x, int y, int size);
void CinderGL_SetSpriteCostume(const char *sprite, int costume);
void CinderGL_SetSpriteVisible(const char *sprite, int visible);
void CinderGL_SetSpriteEffect(const char *sprite, int effect, int value);
void CinderGL_SetBackdrop(int backdrop);
void CinderGL_SetBackdropByName(const char *backdrop);

#endif
