export const nativeHeader = String.raw`#ifndef CINDERGL_H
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
/* Native software API: pixel buffers are RGBA8. Registration copies texture bytes;
 * costume and backdrop numbers are 1-based. Registration returns 1 on success. */
int CinderGL_SetFramebuffer(uint8_t *rgba, size_t byteCount, int width, int height, int stride);
/* Caller-owned framebuffer memory must outlive its registration. If unset, a
 * 480x360 buffer is created. The getter pointer remains valid until replacement. */
const uint8_t *CinderGL_GetFramebuffer(int *width, int *height, int *stride);
int CinderGL_RegisterSpriteTexture(const char *sprite, int costume, int width, int height, const uint8_t *rgba, int stride);
int CinderGL_RegisterBackdropTexture(int backdrop, const char *name, int width, int height, const uint8_t *rgba, int stride);
void CinderGL_ClearTextures(void);
void CinderGL_Render(void);
#ifdef __cplusplus
}
#endif
#endif
`;

export const nativeRenderer = String.raw`#include "CinderGL.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CG_MAX_SPRITES 128
#define CG_MAX_TEXTURES 256
#define CG_NAME 128
#define CG_DEFAULT_W 480
#define CG_DEFAULT_H 360
#define CG_MAX_DIM 8192
#define CG_MAX_BYTES (64u * 1024u * 1024u)

typedef struct { char name[CG_NAME]; float x, y, size, direction; int visible, costume, rotation, z, color, ghost, brightness; } CGSprite;
typedef struct { char name[CG_NAME]; int backdrop, costume, width, height, stride; uint8_t *pixels; } CGTexture;
static CGSprite g_sprites[CG_MAX_SPRITES];
static CGTexture g_textures[CG_MAX_TEXTURES];
static int g_sprite_count, g_texture_count, g_next_z = 1, g_backend, g_backdrop = 1;
static char g_backdrop_name[CG_NAME];
static uint8_t *g_pixels, *g_owned_pixels;
static int g_width, g_height, g_stride;

static int cg_name(char dst[CG_NAME], const char *src) {
    size_t n;
    if (!src || !src[0]) return 0;
    n = strlen(src); if (n >= CG_NAME) return 0;
    memcpy(dst, src, n + 1); return 1;
}
static int cg_valid_image(int w, int h, int stride, const uint8_t *p) {
    return p && w > 0 && h > 0 && w <= CG_MAX_DIM && h <= CG_MAX_DIM && stride >= w * 4 &&
        (size_t)stride * (size_t)h <= CG_MAX_BYTES;
}
static CGSprite *cg_sprite(const char *name, int create) {
    int i; char safe[CG_NAME];
    if (!cg_name(safe, name)) return NULL;
    for (i = 0; i < g_sprite_count; ++i) if (!strcmp(g_sprites[i].name, safe)) return &g_sprites[i];
    if (!create || g_sprite_count == CG_MAX_SPRITES) return NULL;
    i = g_sprite_count++; memset(&g_sprites[i], 0, sizeof(g_sprites[i]));
    strcpy(g_sprites[i].name, safe); g_sprites[i].size = 100; g_sprites[i].direction = 90; g_sprites[i].costume = 1;
    g_sprites[i].visible = 1; g_sprites[i].rotation = CINDERGL_ROTATION_ALL_AROUND; g_sprites[i].z = g_next_z++;
    return &g_sprites[i];
}
static CGTexture *cg_texture(const char *name, int costume, int backdrop) {
    int i;
    for (i = 0; i < g_texture_count; ++i) {
        if (g_textures[i].backdrop == backdrop && g_textures[i].costume == costume &&
            (!name || !name[0] || !strcmp(g_textures[i].name, name))) return &g_textures[i];
    }
    return NULL;
}
static void cg_blend(uint8_t *dst, const uint8_t *src, int alpha, int brightness, int color) {
    int a = ((int)src[3] * alpha) / 255, k;
    if (!a) return;
    for (k = 0; k < 3; ++k) {
        int c = (int)src[k] * brightness / 100;
        if (color) { if (k == 0) c = (c + color * 2) % 256; else if (k == 1) c = (c + color) % 256; }
        if (c < 0) c = 0;
        if (c > 255) c = 255;
        dst[k] = (uint8_t)((c * a + dst[k] * (255 - a)) / 255);
    }
    dst[3] = (uint8_t)(a + dst[3] * (255 - a) / 255);
}
static void cg_render_sprite(CGSprite *s) {
    CGTexture *t = cg_texture(s->name, s->costume, 0); int w, h, x, y, alpha, brightness;
    float angle, cs, sn; int ox, oy, lx, ly, rx, by;
    if (!s->visible || !t || s->size <= 0) return;
    w = (int)(t->width * s->size / 100.0f); h = (int)(t->height * s->size / 100.0f);
    if (w < 1 || h < 1) return;
    angle = s->rotation == CINDERGL_ROTATION_NONE ? 0.0f : (s->direction - 90.0f) * 0.01745329252f;
    cs = cosf(angle); sn = sinf(angle); ox = g_width / 2 + (int)s->x; oy = g_height / 2 - (int)s->y;
    /* Inverse-map destination pixels to the source for nearest-neighbour rotation. */
    { int radius = (int)sqrtf((float)w * w + (float)h * h) / 2 + 1; lx = ox - radius; rx = ox + radius; ly = oy - radius; by = oy + radius; }
    if (lx < 0) lx = 0;
    if (ly < 0) ly = 0;
    if (rx >= g_width) rx = g_width - 1;
    if (by >= g_height) by = g_height - 1;
    alpha = (100 - (s->ghost < 0 ? 0 : s->ghost > 100 ? 100 : s->ghost)) * 255 / 100;
    brightness = 100 + s->brightness; if (brightness < 0) brightness = 0; if (brightness > 400) brightness = 400;
    for (y = ly; y <= by; ++y) for (x = lx; x <= rx; ++x) {
        float tx = (x - ox) * cs + (y - oy) * sn + w / 2.0f;
        float ty = -(x - ox) * sn + (y - oy) * cs + h / 2.0f;
        int sx = (int)(tx * t->width / w), sy = (int)(ty * t->height / h);
        if (s->rotation == CINDERGL_ROTATION_LEFT_RIGHT && s->direction < 0) sx = t->width - 1 - sx;
        if (sx >= 0 && sy >= 0 && sx < t->width && sy < t->height) {
            const uint8_t *src = t->pixels + (size_t)sy * t->stride + (size_t)sx * 4;
            cg_blend(g_pixels + (size_t)y * g_stride + (size_t)x * 4, src, alpha, brightness, s->color);
        }
    }
}
static void cg_render(void) {
    int x, y, drawn = 0;
    if (!g_pixels || !g_width || !g_height) return;
    for (y = 0; y < g_height; ++y) for (x = 0; x < g_width; ++x) {
        uint8_t *p = g_pixels + (size_t)y * g_stride + (size_t)x * 4;
        p[0] = p[1] = p[2] = 255; p[3] = 255;
    }
    { CGTexture *b = cg_texture(g_backdrop_name[0] ? g_backdrop_name : NULL, g_backdrop, 1);
      if (b) for (y = 0; y < g_height; ++y) for (x = 0; x < g_width; ++x) {
          const uint8_t *src = b->pixels + (size_t)(y * b->height / g_height) * b->stride + (size_t)(x * b->width / g_width) * 4;
          cg_blend(g_pixels + (size_t)y * g_stride + (size_t)x * 4, src, 255, 100, 0);
      }
    }
    /* Simple draw order by repeated minimum search; z assigned monotonically and ties are harmless. */
    { int last = -2147483647;
      for (drawn = 0; drawn < g_sprite_count; ++drawn) {
          int i, pick = -1, z = 2147483647;
          for (i = 0; i < g_sprite_count; ++i) if (g_sprites[i].z > last && g_sprites[i].z < z) { z = g_sprites[i].z; pick = i; }
          if (pick < 0) break;
          cg_render_sprite(&g_sprites[pick]); last = z;
      }
    }
}
static void cg_changed(void) { cg_render(); }
void CinderGL_Init(void) {
    CinderGL_ClearTextures(); g_sprite_count = 0; g_next_z = 1; g_backdrop = 1; g_backdrop_name[0] = 0; g_backend = CINDERGL_BACKEND_CANVAS2D;
    if (!g_pixels) { g_owned_pixels = (uint8_t *)calloc((size_t)CG_DEFAULT_W * CG_DEFAULT_H, 4); if (g_owned_pixels) { g_pixels = g_owned_pixels; g_width = CG_DEFAULT_W; g_height = CG_DEFAULT_H; g_stride = CG_DEFAULT_W * 4; } }
    memset(g_sprites, 0, sizeof(g_sprites)); cg_render();
}
void CinderGL_SetBackend(int backend) { if (backend >= 0 && backend <= 2) g_backend = backend; cg_changed(); }
int CinderGL_SetFramebuffer(uint8_t *rgba, size_t bytes, int w, int h, int stride) {
    if (!rgba || w <= 0 || h <= 0 || w > CG_MAX_DIM || h > CG_MAX_DIM || stride < w * 4 || (size_t)stride * h > bytes) return 0;
    free(g_owned_pixels); g_owned_pixels = NULL; g_pixels = rgba; g_width = w; g_height = h; g_stride = stride; cg_changed(); return 1;
}
const uint8_t *CinderGL_GetFramebuffer(int *w, int *h, int *stride) {
    if (!g_pixels) CinderGL_Init();
    cg_render();
    if (w) *w = g_width;
    if (h) *h = g_height;
    if (stride) *stride = g_stride;
    return g_pixels;
}
static int cg_register(const char *name, int id, int backdrop, int w, int h, const uint8_t *rgba, int stride) {
    char safe[CG_NAME]; int i, row; CGTexture *t = NULL; uint8_t *copy;
    if (!cg_name(safe, name) || id < 1 || !cg_valid_image(w, h, stride, rgba)) return 0;
    for (i = 0; i < g_texture_count; ++i) if (g_textures[i].backdrop == backdrop && g_textures[i].costume == id && !strcmp(g_textures[i].name, safe)) { t = &g_textures[i]; break; }
    if (!t) { if (g_texture_count == CG_MAX_TEXTURES) return 0; t = &g_textures[g_texture_count++]; memset(t, 0, sizeof(*t)); }
    copy = (uint8_t *)malloc((size_t)w * h * 4); if (!copy) return 0;
    for (row = 0; row < h; ++row) memcpy(copy + (size_t)row * w * 4, rgba + (size_t)row * stride, (size_t)w * 4);
    free(t->pixels); t->pixels = copy; strcpy(t->name, safe); t->costume = id; t->backdrop = backdrop; t->width = w; t->height = h; t->stride = w * 4; cg_changed(); return 1;
}
int CinderGL_RegisterSpriteTexture(const char *name, int costume, int w, int h, const uint8_t *p, int stride) { return cg_register(name, costume, 0, w, h, p, stride); }
int CinderGL_RegisterBackdropTexture(int id, const char *name, int w, int h, const uint8_t *p, int stride) { char generated[CG_NAME]; if (!name || !name[0]) { if (id < 1) return 0; snprintf(generated, sizeof(generated), "%d", id); name = generated; } return cg_register(name, id, 1, w, h, p, stride); }
void CinderGL_ClearTextures(void) { int i; for (i = 0; i < g_texture_count; ++i) free(g_textures[i].pixels); memset(g_textures, 0, sizeof(g_textures)); g_texture_count = 0; cg_changed(); }
void CinderGL_Render(void) { cg_render(); }
void CinderGL_DrawSprite(const char *n, int x, int y, int size) { CGSprite *s = cg_sprite(n, 1); if (s) { s->x=x; s->y=y; s->size=size<0?0:size>10000?10000:size; s->visible=1; cg_changed(); } }
void CinderGL_SetSpritePosition(const char *n, int x, int y) { CGSprite *s=cg_sprite(n,1); if(s){s->x=x;s->y=y;cg_changed();} }
void CinderGL_MoveSprite(const char *n,int v){CGSprite*s=cg_sprite(n,1);if(s){float a=s->direction*0.01745329252f;s->x+=sinf(a)*v;s->y+=cosf(a)*v;cg_changed();}}
void CinderGL_SetSpriteX(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->x=v;cg_changed();}}
void CinderGL_SetSpriteY(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->y=v;cg_changed();}}
void CinderGL_ChangeSpriteX(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->x+=v;cg_changed();}}
void CinderGL_ChangeSpriteY(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->y+=v;cg_changed();}}
void CinderGL_SetSpriteDirection(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->direction=v;cg_changed();}}
void CinderGL_TurnSprite(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->direction+=v;cg_changed();}}
void CinderGL_SetSpriteRotationStyle(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->rotation=v<0?0:v>2?2:v;cg_changed();}}
static void cg_costume(const char*n,int delta,int set,int value){CGSprite*s=cg_sprite(n,1);int ids[CG_MAX_TEXTURES],count=0,i,at=0;if(!s)return;if(set){s->costume=value<1?1:value;cg_changed();return;}for(i=0;i<g_texture_count;++i)if(!g_textures[i].backdrop&&!strcmp(g_textures[i].name,s->name))ids[count++]=g_textures[i].costume;if(count){for(i=0;i<count;++i)if(ids[i]==s->costume){at=i;break;}s->costume=ids[(at+delta+count)%count];cg_changed();}}
void CinderGL_SetSpriteCostume(const char*n,int v){cg_costume(n,0,1,v);}
void CinderGL_NextSpriteCostume(const char*n){cg_costume(n,1,0,0);}
void CinderGL_PreviousSpriteCostume(const char*n){cg_costume(n,-1,0,0);}
void CinderGL_SetSpriteVisible(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->visible=!!v;cg_changed();}}
void CinderGL_SetSpriteSize(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->size=v<0?0:v>10000?10000:v;cg_changed();}}
void CinderGL_ChangeSpriteSize(const char*n,int v){CGSprite*s=cg_sprite(n,1);if(s){s->size+=v;if(s->size<0)s->size=0;if(s->size>10000)s->size=10000;cg_changed();}}
void CinderGL_SetSpriteEffect(const char*n,int e,int v){CGSprite*s=cg_sprite(n,1);if(!s)return;if(e==0)s->color=v>200?200:v< -200?-200:v;else if(e==1)s->ghost=v>100?100:v<0?0:v;else if(e==2)s->brightness=v>300?300:v< -100?-100:v;cg_changed();}
void CinderGL_ClearSpriteEffects(const char*n){CGSprite*s=cg_sprite(n,1);if(s){s->color=s->ghost=s->brightness=0;cg_changed();}}
void CinderGL_BringSpriteToFront(const char*n){CGSprite*s=cg_sprite(n,1);if(s){s->z=g_next_z++;cg_changed();}}
void CinderGL_SendSpriteToBack(const char*n){CGSprite*s=cg_sprite(n,1);int i,min=s?s->z:0;if(!s)return;for(i=0;i<g_sprite_count;++i)if(g_sprites[i].z<min)min=g_sprites[i].z;s->z=min-1;cg_changed();}
void CinderGL_SetBackdrop(int v){if(v>0)g_backdrop=v;g_backdrop_name[0]=0;cg_changed();}
void CinderGL_SetBackdropByName(const char*n){int i;if(!cg_name(g_backdrop_name,n))return;for(i=0;i<g_texture_count;++i)if(g_textures[i].backdrop&&!strcmp(g_textures[i].name,g_backdrop_name)){g_backdrop=g_textures[i].costume;break;}cg_changed();}
static void cg_cycle_backdrop(int delta){int ids[CG_MAX_TEXTURES],n=0,i;for(i=0;i<g_texture_count;++i)if(g_textures[i].backdrop)ids[n++]=g_textures[i].costume;if(n){int j,at=0;for(j=0;j<n;++j)if(ids[j]==g_backdrop){at=j;break;}g_backdrop=ids[(at+delta+n)%n];g_backdrop_name[0]=0;cg_changed();}}
void CinderGL_NextBackdrop(void){cg_cycle_backdrop(1);}
void CinderGL_PreviousBackdrop(void){cg_cycle_backdrop(-1);}
`;
