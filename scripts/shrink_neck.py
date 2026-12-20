# Shrink the neck of Rider/Upper/Node_18/Head/HeadSkin.
# Run in Blender: Scripting tab > Open this file > Run Script (Ctrl+Z undoes it).
import bpy
from mathutils import Vector

SHRINK = 0.70      # neck radius after = 70% of before
Z_FULL = 1.47      # world height: below this the neck shrinks fully
Z_NONE = 1.64      # above this nothing moves (fades in between)
R_FULL = 0.13      # verts closer than this to the neck axis shrink fully
R_NONE = 0.28      # farther than this (chin, jaw, cheeks) never move

def smooth(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)

obj = bpy.data.objects["HeadSkin"]
was_edit = obj.mode == 'EDIT'
if was_edit:
    bpy.ops.object.mode_set(mode='OBJECT')

mw = obj.matrix_world
inv = mw.inverted()
verts = obj.data.vertices
world = [mw @ v.co for v in verts]

# neck axis = middle of the neck's bounding box near its bottom
zmin = min(p.z for p in world)
ring = [p for p in world if p.z < zmin + 0.06]
cx = (min(p.x for p in ring) + max(p.x for p in ring)) / 2
cy = (min(p.y for p in ring) + max(p.y for p in ring)) / 2

moved = 0
for v, p in zip(verts, world):
    d = Vector((p.x - cx, p.y - cy))
    r = d.length
    w = (1 - smooth(Z_FULL, Z_NONE, p.z)) * (1 - smooth(R_FULL, R_NONE, r))
    if w <= 0:
        continue
    k = 1 - (1 - SHRINK) * w
    v.co = inv @ Vector((cx + d.x * k, cy + d.y * k, p.z))
    moved += 1

obj.data.update()
if was_edit:
    bpy.ops.object.mode_set(mode='EDIT')
print(f"HeadSkin neck shrunk: {moved} verts, axis ({cx:.3f}, {cy:.3f})")
