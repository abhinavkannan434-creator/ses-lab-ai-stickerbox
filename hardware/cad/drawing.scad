include <dimensions.scad>
include <profiles/provisional.scad>
include <parts/printer_tray.scad>
include <parts/pi_cradle.scad>

// Parametric 2D plan drawings. OpenSCAD exports either subassembly as SVG.
draw_target = "printer";

module dim_x(length, y, label) {
    color("black") {
        translate([0, y, 0]) square([length, 0.35], center=true);
        translate([-length/2, y, 0]) circle(d=1.5, $fn=12);
        translate([ length/2, y, 0]) circle(d=1.5, $fn=12);
        translate([0, y+2, 0]) text(label, size=4, halign="center");
    }
}

module dim_y(length, x, label) {
    color("black") {
        translate([x, 0, 0]) square([0.35, length], center=true);
        translate([x, -length/2, 0]) circle(d=1.5, $fn=12);
        translate([x,  length/2, 0]) circle(d=1.5, $fn=12);
        translate([x+3, 0, 0]) rotate(90) text(label, size=4, halign="center");
    }
}

outer_l = printer_length + 2*tray_clearance + 2*rail_width;
outer_w = printer_width + 2*tray_clearance + 2*rail_width;
pi_outer_l = pi_case_length + 2*(rail_width+3);
pi_outer_w = pi_case_width + 2*(rail_width+3);

if (draw_target == "printer") {
    projection(cut=false) printer_tray();
    dim_x(outer_l, -outer_w/2-14, str("overall X ", outer_l, " mm"));
    dim_y(outer_w, outer_l/2+16, str("overall Y ", outer_w, " mm"));
    translate([-outer_l/2, -outer_w/2-24, 0])
        text(fit_profile == "provisional"
            ? "PROVISIONAL — NOT FOR FIT OR FABRICATION"
            : "MEASURED INPUTS — PHYSICAL FIT NOT TESTED", size=4);
} else if (draw_target == "pi") {
    projection(cut=false) pi_cradle();
    dim_x(pi_outer_l, -pi_outer_w/2-14, str("overall X ", pi_outer_l, " mm"));
    dim_y(pi_outer_w, pi_outer_l/2+16, str("overall Y ", pi_outer_w, " mm"));
    translate([-pi_outer_l/2, -pi_outer_w/2-24, 0])
        text(fit_profile == "provisional"
            ? "PROVISIONAL CASE — VERIFY BEFORE FABRICATION"
            : "MEASURED INPUTS — PHYSICAL FIT NOT TESTED", size=4);
} else {
    assert(false, str("Unknown drawing_target: ", draw_target));
}
