# Ochre

The desert has a shared driving surface and additional visible detail near the vehicle.

## Language

**Terrain tile**:
A square region of the desert with a fixed location in the world. The same region can appear at different levels of detail.

**Coarse terrain**:
The continuous driving surface formed by the triangles of adjoining **terrain tiles**. Its height at a given location stays the same regardless of viewing distance.

**Refined terrain**:
A more detailed depiction of **coarse terrain** with small surface variations such as erosion. These variations do not change the surface the tires follow.

**World position**:
A location in the desert measured in metres. Its horizontal coordinates anchor tire tracks and contact shadows independently of how often the ground texture repeats.
