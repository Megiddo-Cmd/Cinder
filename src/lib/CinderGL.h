#ifndef CINDERGL_H
#define CINDERGL_H

/* Cinder's Scratch-aware sprite bridge.
 * Sprite names refer to the current project's sprite targets. */
void CinderGL_Init(void);
void CinderGL_DrawSprite(const char *sprite, int x, int y, int size);
void CinderGL_SetSpriteCostume(const char *sprite, int costume);
void CinderGL_SetSpriteVisible(const char *sprite, int visible);
void CinderGL_SetSpriteEffect(const char *sprite, int effect, int value);

#endif
