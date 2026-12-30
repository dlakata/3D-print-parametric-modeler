// Step-back Gridfinity stack bin, and a flat tray that sits on it, with perforated walls.
//
// Independent implementation. It follows the published behaviour of the
// "ROOK Gridfinity Stack Bin Generator" by 3D Mieks (each bin sits one
// cell back from the bin below) and the wall-pattern idea of "Gridfinity
// Extended" by ostat. It contains no code or meshes from either project.
// Gridfinity is an open system by Zack Freedman.
//
// All sizes in mm. Front of the bin is at y = 0. Print feet down, no supports.

/* [Shape] */
// The tray has four level walls and fits on the open rows of a stack bin, ahead of the bin above.
shape = "bin"; // [bin:Step-back stack bin, tray:Flat tray]

/* [Size] */
// Side of one square cell. 42 is standard Gridfinity; bins and baseplates must share the same size.
cell_size = 42; // [25:0.5:100]
// Width in cells
width_cells = 3; // [1:1:6]
// Depth in cells, at least 2 for a bin. Each bin up should be one cell shallower.
depth_cells = 4; // [1:1:6]
// Feet to stacking seat, at least 49 for a bin. The lip adds 3.8 mm on top. For a tray level with the bin behind it, use that bin's front height.
body_height = 65; // [14:1:154]
// Height of the low front wall (bin only)
front_height = 26; // [16:1:60]
wall = 2; // [1.2:0.2:3.2]

/* [Gridfinity] */
feet = true;
stacking_lip = true;
diamond_floor = true;
// 6 x 2 mm magnet pockets under the feet
magnets = false;

/* [Wall holes] */
hole_pattern = "hexagon"; // [none:None, hexagon:Hexagon, round:Round, diamond:Diamond, square:Square, slots:Vertical slots, voronoi:Voronoi]
// Width of one hole
hole_size = 9; // [3:0.5:20]
// Solid web between holes
hole_spacing = 2.4; // [1.2:0.2:8]
// Solid band around the pattern
hole_border = 5; // [3:0.5:15]
holes_sides = true;
holes_back = true;
// Ignored when the label holder is on
holes_front = false;
voronoi_seed = 7; // [1:1:99]

/* [Label] */
label_holder = false;
// Leave empty for a blank card
label_text = "M4 BOLTS";

/* [Output] */
part = "bin"; // [bin:Bin, label:Label card]

/* [Hidden] */
$fn = 48;
eps = 0.01;

// ---- Gridfinity numbers ----
cell = cell_size;
gap = 0.5;
foot_h = feet ? 4.75 : 0;
lip_h = stacking_lip ? 3.8 : 0;
// Standard lip as [inset from outer face, height above seat], cut off at 3.8
lip_profile = [[2.6, 0], [1.9, 0.7], [1.9, 2.5], [0.6, 3.8], [0.6, 5]];

magnet_at = (cell - gap) / 2 - 7.75;   // 13 on a 42 mm cell

// ---- Derived ----
tray = shape == "tray";
rows = max(depth_cells, tray ? 1 : 2);
W = width_cells * cell - gap;
L = rows * cell - gap;
H = max(body_height, !tray ? 49 : label_holder ? 20 : 14);
Htot = H + lip_h;
floor_z = foot_h + 1.25;
Fh = tray ? H : min(max(front_height, label_holder ? 20 : 14), H - 14);

seat_inset = 4.4;            // width of the ledge the upper feet rest on
seat_t = 0.8;
card_t = 1.2;
slot_t = card_t + 0.3;
guide_t = 1.2;
front_t = label_holder ? guide_t + slot_t + wall : wall;

ramp_y0 = front_t + 3;       // the cheek slope starts here at Fh ...
ramp_y1 = cell - 4.5;        // ... and reaches the top here, ahead of row two

// ---- Lofted solids ----
// Rounded rectangle as points. Every loop has the same count, so loops at
// different heights join into one exact polyhedron without hull().
function rrect(x0, x1, y0, y1, r, n = 8) = [
  for (c = [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180], [x1 - r, y0 + r, 270]],
       k = [0 : n]) [c[0] + r * cos(c[2] + 90 * k / n), c[1] + r * sin(c[2] + 90 * k / n)]];
function inset_plan(i, front = 0) =
  rrect(-W / 2 + i, W / 2 - i, max(i, front), L - i, max(3.75 - i, 1));

// levels = [[z, loop], ...] from bottom to top
module loft(levels) {
  n = len(levels[0][1]);
  m = len(levels);
  polyhedron(
    points = [for (l = levels, p = l[1]) [p[0], p[1], l[0]]],
    faces = concat([[for (k = [0 : n - 1]) k]],
                   [[for (k = [n - 1 : -1 : 0]) (m - 1) * n + k]],
                   [for (j = [0 : m - 2], k = [0 : n - 1], t = [0, 1])
                     let (a = j * n + k, b = j * n + (k + 1) % n)
                     t == 0 ? [a, a + n, b + n] : [a, b + n, b]]),
    convexity = 4);
}

// ---- Feet ----
module foot() {
  function sq(i, r) = rrect(i, cell - gap - i, i, cell - gap - i, r);
  loft([[0, sq(2.95, 0.8)], [0.8, sq(2.15, 1.6)], [2.6, sq(2.15, 1.6)], [foot_h, sq(0, 3.75)], [foot_h + 0.3, sq(0, 3.75)]]);
}
module each_cell(first_row = 0)
  for (i = [0 : width_cells - 1], j = [first_row : 1 : rows - 1])
    translate([-W / 2 + i * cell, j * cell]) children();

// ---- Side outline: low front, sloped cheek, full-height back. A tray is level all round. ----
module side_outline()
  if (tray) translate([-30, -30]) square([L + 60, Htot + 60]);
  else offset(r = 1.5) offset(delta = -1.5)
  offset(delta = -4) offset(r = 4)
    polygon([[-30, -30], [L + 30, -30], [L + 30, Htot], [ramp_y1, Htot],
             [ramp_y0, Fh], [-30, Fh]]);

// (a, b, c) -> (c, a, b): draw in (y, z), extrude along x
module along_x() multmatrix([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0]]) children();

// ---- Interior ----
module cavity() {
  c = floor_bevel;
  z1 = H - seat_t - (seat_inset - wall);
  loft(concat(
    [[floor_z, inset_plan(wall + c, front_t + c)], [floor_z + c, inset_plan(wall, front_t)]],
    stacking_lip ? [[z1, inset_plan(wall, front_t)], [H - seat_t, inset_plan(seat_inset, max(seat_inset, front_t))],
                    [H + 10, inset_plan(seat_inset, max(seat_inset, front_t))]]
                 : [[H + 10, inset_plan(wall, front_t)]]));
}

// Space the feet above drop into. On a bin it starts at row two, so the material
// left ahead of it and between cells locates the upper bin in x and y.
module seat_pocket() each_cell(tray ? 0 : 1)
  loft([for (k = lip_profile) [H + k[1], rrect(k[0], cell - gap - k[0], k[0], cell - gap - k[0], 3.75 - k[0])]]);

// ---- Wall holes ----
// Everything here works in wall coordinates: u along the wall, v up.
hs = hole_size;
rib = hole_spacing;
hb = hole_border;
side_b = max(hb - 2, 1);
v_lo = floor_z + hb;
v_hi = H - max(hb, stacking_lip ? seat_t + seat_inset - wall + 1 : 0);
slope = (Htot - Fh) / (ramp_y1 - ramp_y0);
function ramp(u) = Fh + (u - ramp_y0) * slope - hb * sqrt(1 + slope * slope);
function ramp_inv(v) = ramp_y0 + (v - Fh + hb * sqrt(1 + slope * slope)) / slope;

// zone = [u0, u1, v1, has_ramp]
side_zone = [max(3.75, front_t + 1) + side_b, L - 3.75 - side_b, v_hi, !tray];
back_zone = [-W / 2 + 3.75 + side_b, W / 2 - 3.75 - side_b, v_hi, false];
front_zone = [back_zone[0], back_zone[1], tray ? v_hi : Fh - hb, false];

function top_at(z, u) = z[3] ? min(z[2], max(Fh - hb, ramp(u))) : z[2];
function inside(z, p) = p[0] >= z[0] - eps && p[0] <= z[1] + eps
                     && p[1] >= v_lo - eps && p[1] <= top_at(z, p[0]) + eps;
function all_inside(z, pts) = len([for (p = pts) if (!inside(z, p)) 1]) == 0;

module zone_plan(z) intersection() {
  translate([z[0], v_lo]) square([z[1] - z[0], max(z[2] - v_lo, eps)]);
  if (z[3]) polygon([[z[0] - 1, -50], [z[1] + 1, -50], [z[1] + 1, z[2]], [ramp_inv(z[2]), z[2]],
                     [ramp_inv(Fh - hb), Fh - hb], [z[0] - 1, Fh - hb]]);
  else translate([z[0], -50]) square([z[1] - z[0], z[2] + 50]);
}

// Many closed loops as one polygon: far faster than a union of shapes
module loops(list) {
  starts = [for (i = 0, s = 0; i < len(list); s = s + len(list[i]), i = i + 1) s];
  if (len(list) > 0)
    polygon([for (l = list, p = l) p],
            [for (i = [0 : len(list) - 1]) [for (k = [0 : len(list[i]) - 1]) starts[i] + k]]);
}

function ngon(c, r, n, a) = [for (k = [0 : n - 1]) [c[0] + r * cos(a + 360 * k / n), c[1] + r * sin(a + 360 * k / n)]];
function hole_loop(c) =
  hole_pattern == "hexagon" ? ngon(c, hs / sqrt(3), 6, 90) :
  hole_pattern == "round"   ? ngon(c, hs / 2, 24, 0) :
  hole_pattern == "diamond" ? ngon(c, hs / 2, 4, 0) :
                              ngon(c, hs / sqrt(2), 4, 45);

module lattice(z) {
  stagger = hole_pattern != "square";
  pu = hole_pattern == "diamond" ? hs + rib * sqrt(2) : hs + rib;
  pv = hole_pattern == "diamond" ? pu / 2 : stagger ? pu * sqrt(3) / 2 : pu;
  hv = hole_pattern == "hexagon" ? hs / sqrt(3) : hs / 2;
  nu = floor((z[1] - z[0] - hs) / pu + eps);
  nv = floor((z[2] - v_lo - 2 * hv) / pv + eps);
  if (nu >= 0 && nv >= 0) {
    u0 = (z[0] + z[1] - nu * pu) / 2;
    v0 = (v_lo + z[2] - nv * pv) / 2;
    loops([for (j = [0 : nv], i = [-1 : nu])
      let (l = hole_loop([u0 + (i + (stagger && j % 2 == 1 ? 0.5 : 0)) * pu, v0 + j * pv]))
      if (all_inside(z, l)) l]);
  }
}

// Vertical slots follow the cheek slope. Tall walls get cross ribs.
module slot_row(z) {
  pu = hs + rib;
  nu = floor((z[1] - z[0] - hs) / pu + eps);
  tall = z[2] - v_lo;
  k = max(1, ceil(tall / 48));
  xr = max(rib, 3);
  seg = (tall - (k - 1) * xr) / k;
  u0 = (z[0] + z[1] - nu * pu) / 2;
  if (nu >= 0 && tall > hs) loops([for (i = [0 : nu], s = [0 : k - 1])
    let (u = u0 + i * pu, lo = v_lo + s * (seg + xr),
         hi = min(lo + seg, top_at(z, u - hs / 2), top_at(z, u + hs / 2)))
    if (hi - lo >= hs * 1.25)
      concat([for (a = [0 : 15 : 180]) [u + hs / 2 * cos(a), hi - hs / 2 + hs / 2 * sin(a)]],
             [for (a = [180 : 15 : 360]) [u + hs / 2 * cos(a), lo + hs / 2 + hs / 2 * sin(a)]])]);
}

// Voronoi: clip a square by the half-plane towards each neighbour, moved in
// by half a web, so every web is exactly hole_spacing wide.
function clip(poly, m, n) = [for (i = [0 : 1 : len(poly) - 1])
  let (a = poly[i], b = poly[(i + 1) % len(poly)], da = (a - m) * n, db = (b - m) * n)
  each concat(da <= 0 ? [a] : [], da * db < 0 ? [a + (b - a) * da / (da - db)] : [])];
function clip_all(poly, c, nb, i = 0) = i >= len(nb) || len(poly) < 3 ? poly :
  let (d = nb[i] - c, n = d / norm(d))
  clip_all(clip(poly, c + d / 2 - n * rib / 2, n), c, nb, i + 1);

module voronoi(z) {
  p = hs * 1.1 + rib;
  nu = ceil((z[1] - z[0]) / p) + 1;
  nv = ceil((z[2] - v_lo) / p) + 1;
  if (z[2] - v_lo > 3) {
    rnd = rands(-0.38, 0.38, 2 * (nu + 5) * (nv + 5), voronoi_seed);
    seeds = [for (i = [0 : nu + 4]) [for (j = [0 : nv + 4])
      [z[0] + (i - 2.5 + (j % 2) / 2 + rnd[2 * (i * (nv + 5) + j)]) * p,
       v_lo + (j - 2.5 + rnd[2 * (i * (nv + 5) + j) + 1]) * p]]];
    offset(r = 0.8, $fn = 20) offset(delta = -0.8) intersection() {
      zone_plan(z);
      loops([for (i = [1 : nu + 3], j = [1 : nv + 3])
        let (c = seeds[i][j],
             nb = [for (a = [max(i - 2, 0) : min(i + 2, nu + 4)], b = [max(j - 2, 0) : min(j + 2, nv + 4)])
                   if (a != i || b != j) seeds[a][b]],
             l = clip_all([c + [-p, -p] * 1.5, c + [p, -p] * 1.5, c + [p, p] * 1.5, c + [-p, p] * 1.5], c, nb))
        if (len(l) > 2) l]);
    }
  }
}

module pattern(z)
  if (hole_pattern == "slots") slot_row(z);
  else if (hole_pattern == "voronoi") voronoi(z);
  else if (hole_pattern != "none") lattice(z);

// Whether a wall has room for at least one hole
function fits(z) = let (u = z[1] - z[0], v = z[2] - v_lo, k = max(1, ceil(v / 48)))
  hole_pattern == "none" ? false :
  hole_pattern == "voronoi" ? min(u, v) > 3 :
  hole_pattern == "slots" ? u >= hs - eps && (v - (k - 1) * max(rib, 3)) / k >= hs * 1.25 :
  u >= hs - eps && v >= (hole_pattern == "hexagon" ? 2 * hs / sqrt(3) : hs) - eps;

module wall_holes() if (hole_pattern != "none") {
  if (holes_sides) along_x() translate([0, 0, -W]) linear_extrude(2 * W) pattern(side_zone);
  if (holes_back) translate([0, L + 1, 0]) rotate([90, 0, 0]) linear_extrude(wall + 1.5) pattern(back_zone);
  if (holes_front && !label_holder) translate([0, wall + 0.5, 0]) rotate([90, 0, 0]) linear_extrude(wall + 1.5) pattern(front_zone);
}

// ---- Label holder and card ----
slot_z = floor_z + 1.5;
slot_w = W - 10;
window_w = slot_w - 4;
card_w = slot_w - 0.5;
card_h = Fh - slot_z - 0.3;

module label_slot() {
  translate([-slot_w / 2, guide_t, slot_z]) cube([slot_w, slot_t, H]);
  translate([-window_w / 2, -1, slot_z + 2]) cube([window_w, guide_t + 1 + eps, H]);
}
module label_card() {
  linear_extrude(card_t) translate([-card_w / 2, -card_h / 2]) offset(r = 0.6) offset(delta = -0.6) square([card_w, card_h]);
  n = len(label_text);
  if (n > 0) {
    // Bold capitals are about as wide as they are tall
    size = min((card_h - 2) * 0.6, (window_w - 3) / (1.02 * n));
    translate([0, 1, card_t - eps]) linear_extrude(0.6 + eps)
      text(label_text, size = size, font = "Liberation Sans:style=Bold", halign = "center", valign = "center");
  }
}

// ---- Raised diamond texture on the floor ----
module floor_texture() {
  p = 5.2;
  i = wall + 2.2;
  nx = floor((W / 2 - i) / p);
  ny = floor((L - i - max(i, front_t + 2.2) - 3) / p * 2);
  y0 = max(i, front_t + 2.2) + 1.7;
  translate([0, 0, floor_z - 0.2]) linear_extrude(0.2 + texture_h) loops([for (j = [0 : ny], k = [-nx : nx])
    let (x = (k + (j % 2) / 2) * p, y = y0 + j * p / 2)
    if (abs(x) + 1.7 < W / 2 - i) [[x - 1.7, y], [x, y - 1.7], [x + 1.7, y], [x, y + 1.7]]]);
}

// ---- Usable interior ----
// Largest square-cornered box that drops straight in and still clears a bin
// stacked on top. The floor bevel, the rounded corners and the narrower
// opening under the stacking lip all reduce it.
floor_bevel = 1.2;
texture_h = diamond_floor ? 0.5 : 0;
function corner_loss(r) = r * (1 - sqrt(0.5)) + 0.02;
rest_z = floor_z + texture_h;
rest_r = let (t = texture_h / floor_bevel)
  max(3.75 - wall - floor_bevel, 1) * (1 - t) + max(3.75 - wall, 1) * t;
rest_loss = floor_bevel - texture_h + corner_loss(rest_r);
box_side = max(wall + rest_loss, stacking_lip ? seat_inset + corner_loss(1) : 0);
box_front = max(front_t + rest_loss, tray && stacking_lip ? max(seat_inset, front_t) + corner_loss(1) : 0);
function tenth(x) = floor(x * 10 + 0.001) / 10;
inside = [tenth(W - 2 * box_side), tenth(L - box_front - box_side), tenth(H - rest_z)];
inside_at = [box_front, rest_z];

module bin() {
  difference() {
    union() {
      if (feet) each_cell() foot();
      intersection() {
        loft([[foot_h, inset_plan(0)], [Htot, inset_plan(0)]]);
        along_x() translate([0, 0, -W]) linear_extrude(2 * W) side_outline();
      }
    }
    cavity();
    if (stacking_lip) seat_pocket();
    wall_holes();
    if (label_holder) label_slot();
    if (magnets && feet) each_cell() for (x = [-magnet_at, magnet_at], y = [-magnet_at, magnet_at])
      translate([(cell - gap) / 2 + x, (cell - gap) / 2 + y, -1]) cylinder(d = 6.5, h = 3.4);
  }
  if (diamond_floor) floor_texture();
}

if (part == "label") label_card();
else {
  echo(inside = inside, inside_at = inside_at, holes_fit = [fits(side_zone), fits(back_zone), !label_holder && fits(front_zone)]);
  bin();
}
