// Shared design constants and helpers. Units are millimetres.
fit_profile = "provisional";
final_fit_valid = false;

edge_radius = 1.5;
rail_width = 14;
rail_height = 8;
tray_clearance = 4;
stop_height = 16;
stop_thickness = 8;
stop_slot_length = 24;
stop_slot_width = 4.5;
fastener_clearance = 4.5;
strap_slot_length = 12;
strap_slot_width = 3.5;
foot_pad_extra = 2;
tray_rib_width = 5;
tray_rib_height = 3;
tray_rib_radius = 1;
base_segment_length = 120;
base_segment_width = 18;
base_segment_height = 8;
splice_length = 46;
splice_width = 18;
splice_thickness = 4;
bed_x = 220;
bed_y = 220;

assert(fit_profile != "measured" || final_fit_valid,
       "Measured profile denied: run validate_profile.py and supply all measurements.");

module rounded_block(size=[10, 10, 5], radius=edge_radius) {
    r = min(radius, min(size[0], min(size[1], size[2])) / 2);
    if (r <= 0)
        cube(size, center=true);
    else
        hull()
            for (x=[-1, 1], y=[-1, 1], z=[-1, 1])
                translate([x*(size[0]/2-r), y*(size[1]/2-r), z*(size[2]/2-r)])
                    sphere(r=r, $fn=20);
}

module slot_cut(length, width, height, center=true) {
    hull() {
        translate([-(length-width)/2, 0, 0]) cylinder(d=width, h=height, center=center, $fn=24);
        translate([ (length-width)/2, 0, 0]) cylinder(d=width, h=height, center=center, $fn=24);
    }
}

module rounded_2d(length, width, radius=edge_radius) {
    r = min(radius, min(length, width)/2);
    offset(r=r) square([length-2*r, width-2*r], center=true);
}
