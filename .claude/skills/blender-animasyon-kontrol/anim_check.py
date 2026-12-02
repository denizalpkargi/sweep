"""Animation sanity checks for a humanoid (Mixamo-style) armature.

Run headless, read-only (the .blend is never saved):
  blender -b file.blend --python anim_check.py -- --arm Armature [--actions a,b] [--inplace] [--json out.json]

Checks per action:
  scale      bone scale keys that change value (engines dislike them)
  flip       quaternion sign flips between frames (causes spins on blend)
  elbow      elbow pointing forward (should point back / out)
  knee       knee pointing backward (hyperextension)
  bend       elbow/knee bend > 155 deg (past natural range)
  shoulder   arm raised > 110 deg while the clavicle stays at rest
  twist      hand twisted > 90 deg around the forearm (candy-wrapper risk)
  slide      grounded foot drifts (root motion) or jitters (in-place)

Bone names are found by suffix (LeftArm, LeftForeArm, LeftHand, LeftShoulder,
LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase and Right*), so mixamorig:,
mixamorig1: or no prefix all work. Character forward is taken from the rest
pose foot->toe direction, so it does not depend on import axes.
"""
import bpy, sys, math, json, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--arm", default=None, help="armature object name (default: first armature)")
ap.add_argument("--actions", default="", help="comma separated action names (default: all with bone curves)")
ap.add_argument("--inplace", action="store_true", help="cycles are in-place (grounded foot moves backward at constant speed)")
ap.add_argument("--json", default="", help="write findings to this file")
a = ap.parse_args(argv)

arm = bpy.data.objects.get(a.arm) if a.arm else next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
if not arm or arm.type != "ARMATURE":
    sys.exit("no armature found (use --arm)")

def find(suffix):
    for b in arm.pose.bones:
        if b.name.split(":")[-1] == suffix:
            return b.name
    return None

B = {}
for side in ("Left", "Right"):
    for part in ("Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"):
        B[side + part] = find(side + part)
missing = [k for k, v in B.items() if v is None]
if missing:
    print("WARN missing bones:", ", ".join(missing))

def fcurves(act):
    try:
        return list(act.fcurves)
    except AttributeError:  # Blender 5: slotted actions
        out = []
        for lay in act.layers:
            for st in lay.strips:
                for cb in st.channelbags:
                    out += list(cb.fcurves)
        return out

def wpos(name, rest=False):
    if rest:
        return arm.matrix_world @ arm.data.bones[name].head_local
    return arm.matrix_world @ arm.pose.bones[name].head

# character forward from rest pose feet
fwd = Vector((0, 0, 0))
for side in ("Left", "Right"):
    f, t = B[side + "Foot"], B[side + "ToeBase"]
    if f and t:
        d = wpos(t, True) - wpos(f, True)
        d.z = 0
        fwd += d
fwd = fwd.normalized() if fwd.length > 1e-6 else Vector((0, -1, 0))
leg_len = 1.0
if B["LeftUpLeg"] and B["LeftFoot"]:
    leg_len = (wpos(B["LeftUpLeg"], True) - wpos(B["LeftFoot"], True)).length
tol = 0.03 * leg_len

def offset(a_, b_, c_):
    """Middle joint's offset from the root->end line (None if nearly straight)."""
    ac = c_ - a_
    if ac.length < 1e-6:
        return None
    p = a_ + ac * ((b_ - a_).dot(ac) / ac.length_squared)
    o = b_ - p
    return o if o.length > 0.02 * ac.length else None

def twist_y(q):
    """Twist angle around the bone's own Y axis (swing-twist split)."""
    return math.degrees(2 * math.atan2(q.y, q.w)) if (abs(q.w) + abs(q.y)) > 1e-9 else 0.0

def ang(u, v):
    return math.degrees(u.angle(v)) if u.length > 1e-9 and v.length > 1e-9 else 0.0

def runs(frames):
    out, cur = [], []
    for f in frames:
        if cur and f != cur[-1] + 1:
            out.append(cur); cur = []
        cur.append(f)
    if cur:
        out.append(cur)
    return [r for r in out if len(r) >= 3]

if not arm.animation_data:
    arm.animation_data_create()
orig = arm.animation_data.action
want = [s for s in a.actions.split(",") if s]
acts = [bpy.data.actions[n] for n in want] if want else [
    x for x in bpy.data.actions if any(fc.data_path.startswith("pose.bones") for fc in fcurves(x))]

report = {}
scene = bpy.context.scene
for act in acts:
    arm.animation_data.action = act
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    F = {"scale": [], "flip": [], "elbow": [], "knee": [], "bend": [], "shoulder": [], "twist": [], "slide": []}
    for fc in fcurves(act):
        if fc.data_path.endswith(".scale") and len(fc.keyframe_points):
            vals = [k.co[1] for k in fc.keyframe_points]
            if max(vals) - min(vals) > 1e-4:
                F["scale"].append(fc.data_path)
    prevq, foot = {}, {s: [] for s in ("Left", "Right")}
    cnt = {k: {} for k in ("elbow", "knee", "bend", "shoulder", "twist", "flip")}

    def hit(kind, key, f):
        cnt[kind].setdefault(key, []).append(f)

    for f in range(f0, f1 + 1):
        scene.frame_set(f)
        for pb in arm.pose.bones:
            if pb.rotation_mode == "QUATERNION":
                q = pb.rotation_quaternion.copy()
                if pb.name in prevq and prevq[pb.name].dot(q) < 0:
                    hit("flip", pb.name, f)
                prevq[pb.name] = q
        for side in ("Left", "Right"):
            up, lo, en = B[side + "Arm"], B[side + "ForeArm"], B[side + "Hand"]
            if up and lo and en:
                pa, pm, pc = wpos(up), wpos(lo), wpos(en)
                o = offset(pa, pm, pc)
                if o is not None and o.normalized().dot(fwd) > 0.5:
                    hit("elbow", side, f)
                if ang(pm - pa, pc - pm) > 155:
                    hit("bend", side + "ForeArm", f)
                if abs(twist_y(arm.pose.bones[en].matrix_basis.to_quaternion())) > 90:
                    hit("twist", side + "Hand", f)
                sh = B[side + "Shoulder"]
                if sh and ang(pm - pa, Vector((0, 0, -1))) > 110:
                    q = arm.pose.bones[sh].matrix_basis.to_quaternion()
                    if math.degrees(2 * math.acos(min(1.0, abs(q.w)))) < 8:
                        hit("shoulder", side, f)
            ul, ll, ft = B[side + "UpLeg"], B[side + "Leg"], B[side + "Foot"]
            if ul and ll and ft:
                pa, pm, pc = wpos(ul), wpos(ll), wpos(ft)
                o = offset(pa, pm, pc)
                if o is not None and o.normalized().dot(fwd) < -0.5:
                    hit("knee", side, f)
                if ang(pm - pa, pc - pm) > 155:
                    hit("bend", side + "Leg", f)
                toe = B[side + "ToeBase"]
                pts = [pc] + ([wpos(toe)] if toe else [])
                foot[side].append((f, min(pts, key=lambda v: v.z).copy()))
    for kind, d in cnt.items():
        for key, fr in d.items():
            F[kind].append({"bone": key, "frames": len(fr), "first": fr[0], "last": fr[-1]})
    for side, seq in foot.items():
        if len(seq) < 3:
            continue
        zs = sorted(p.z for _, p in seq)
        ground = zs[max(0, int(0.05 * len(zs)) - 1)]
        pos = dict(seq)
        on = [f for f, p in seq if p.z < ground + tol]
        for r in runs(on):
            xy = [Vector((pos[f].x, pos[f].y)) for f in r]
            drift = (xy[-1] - xy[0]).length
            n = len(xy)
            jit = max((xy[i] - (xy[0] + (xy[-1] - xy[0]) * (i / (n - 1)))).length for i in range(n))
            if jit > tol * 0.5 or (not a.inplace and drift > tol):
                F["slide"].append({"foot": side, "frames": f"{r[0]}-{r[-1]}",
                                   "drift_m": round(drift, 4), "jitter_m": round(jit, 4)})
    report[act.name] = F
    print(f"\n== {act.name}  frames {f0}-{f1}  findings {sum(len(v) for v in F.values())}")
    for k, v in F.items():
        for item in v:
            print(f"  {k:8s} {item}")

arm.animation_data.action = orig
print(f"\nforward={tuple(round(c, 3) for c in fwd)} leg_len={leg_len:.3f} contact_tol={tol:.3f}")
if a.json:
    with open(a.json, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1)
