---
name: blender-animasyon-kontrol
description: Checks and rules for humanoid character animation in Blender driven by Python (Mixamo/Meshy rigs such as Aybar, Tepegöz) before exporting to Godot. Use when fixing elbow or knee direction, shoulder position, arm twist, IK pole targets, joint limits, foot sliding, quaternion flips or attack timing, or before exporting an animated GLB.
---

# Blender animation checks (KUT)

Some rules below come from arjun988/blender-skills (`animation` and `rigging` skills,
MIT licence). The checker script and the pole-angle recipe were written for this project.

Remember the one-Blender rule: check `Get-Process blender` before you start Blender.
If one is already running, wait.

## 1. Measure before and after every change

```
blender -b <file>.blend --python .claude/skills/blender-animasyon-kontrol/anim_check.py -- --arm <Armature> [--actions a,b] [--inplace] [--json out.json]
```

The script is read-only and never saves the file. It checks every action for the following:
`elbow` (elbow points forward), `knee` (knee bends backward), `bend` (bend over 155°),
`shoulder` (arm raised over 110° while the clavicle stays still), `twist` (hand twisted
over 90° around the forearm), `slide` (planted foot drifts or jitters), `flip` (quaternion
sign flip), `scale` (bone scale keys). The script works out which way the character faces
from the rest-pose foot→toe direction, so import axes do not matter. Run it on the old
action and on the fixed one, and report the findings count for both. Only call a fix done
when the count goes down and a render shows it.

## 2. IK and pole targets (elbow and knee direction)

- Every IK limb gets a pole target. Elbow poles go **behind** the elbow and knee poles
  go **in front** of the knee, about one limb length away from the joint.
- Set the chain length explicitly: 2 for upper arm + forearm.
- Compute the pole angle. Do not guess it, because a wrong angle twists the whole limb
  around its axis. Use the rest pose with pose bones:

```python
def signed_angle(v1, v2, ref):
    a = v1.angle(v2)
    return -a if v1.cross(v2).dot(ref) < 0 else a
base, mid = arm.pose.bones[upper], arm.pose.bones[lower]   # IK constraint sits on `lower`
pole = arm.pose.bones[pole_name].head                      # or empty location in armature space
pole_normal = (mid.tail - base.head).cross(pole - base.head)
proj = pole_normal.cross(base.tail - base.head)
ik.pole_angle = signed_angle(base.x_axis, proj, base.tail - base.head)
```

- Check it with IK at influence 1 in the rest pose. The limb must not rotate when IK
  is switched on.
- Limit joints with the IK solver's own limits (`pb.use_ik_limit_x`, `ik_min_x`,
  `ik_max_x`, `lock_ik_y/z`), because a Limit Rotation constraint does not stop the
  IK solve. The elbow and knee are hinges: lock the two axes they do not bend on.
  Find the bend axis first by rotating the bone in a test, because Mixamo bone axes
  are not uniform.

## 3. Shoulder and clavicle

- Once the arm goes above horizontal (roughly 90°), the clavicle (`*Shoulder`) has to
  rotate as well. Give it about a third of the extra raise. An arm raised over 110°
  with the clavicle at rest looks dislocated (`shoulder` finding).
- When bending the elbow, do not move the shoulder with the upper arm. Keep the
  clavicle rotation in its own channel.

## 4. Forearm twist (candy wrapper)

- Mixamo rigs have no twist bones. A hand rotating over 90° around the forearm
  collapses the wrist (`twist` finding). In the animation, spread the twist: about
  half on the hand and half on the forearm's Y axis.
- If a twist bone gets added, the forearm twist bone takes about 1/3 of its weight
  from the upper bone and 2/3 from the lower bone (source: blender-skills humanoid-rig).
- Weights at the bend centre are a gradient, never a hard 1.0/0.0. Use at most 4
  influences per vertex.

## 5. Planted feet (foot sliding)

- A foot touching the ground should not move between contact frames in root motion.
  In an in-place cycle it should move backward at a constant speed (`--inplace`).
  Fix sliding with an IK foot target plus keys, or with a Child Of constraint keyed
  on and off at contact.
- In-place attacks must have zero foot sliding.

## 6. Timing (30 fps game clips)

| Phase | Frames |
|---|---|
| Anticipation (wind-up, weight shift) | 4–8 |
| Action (strike, shortest phase) | 2–4 |
| Follow-through | 4–8 |
| Recovery back to idle | 8–16 |

- Hit reaction: 2–4 frame impact pose, then 8–12 frames of recoil. Light attack total
  is 20–24 frames, heavy is 30–40. Place the cancel window at about 60% of the clip.
- Walk 24–32, run 16–24, idle 60–120 loop. The first and last frames of a loop must
  match, with no visible seam.
- Silhouette test: in the freeze frame of the action phase, the attack direction
  must be readable.

## 7. Keys and export

- Block with Constant interpolation, then switch to Bezier. Do not use Linear on
  organic motion.
- Do not key bone scale (`scale` finding). Run Euler filter / quaternion continuity
  (`flip` finding: a sign flip makes the bone spin during a blend).
- Write down in-place vs root motion for each clip. One action is one clip, named
  the same way as in Godot.
- Never scale bones in the bind pose.
- Test poses: T/A-pose, arms fully up, deep crouch, extreme neck turn.
