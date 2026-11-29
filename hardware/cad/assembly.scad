include <dimensions.scad>
include <profiles/provisional.scad>
include <parts/printer_tray.scad>
include <parts/base.scad>
include <parts/pi_cradle.scad>
include <parts/cable_guide.scad>
include <parts/mic_holder.scad>
include <parts/fit_coupon.scad>

part = "assembly_preview";
show_visual_placeholders = true;

module printer_placeholder() {
    color([0.72, 0.74, 0.78, 0.42])
        translate([0, 0, rail_height + 3 + printer_height/2])
            rounded_block([printer_length, printer_width, printer_height], 3);
}

module pi_case_placeholder() {
    color([0.95, 0.82, 0.12, 0.55])
        translate([printer_length/2 + pi_case_length/2 + tray_clearance + 2*rail_width + 27, 0, pi_case_height/2 + 4])
            rounded_block([pi_case_length, pi_case_width, pi_case_height], 2);
}

module exploded_preview() {
    color([0.15, 0.28, 0.38]) printer_tray();
    color([0.22, 0.48, 0.55])
        for (x=[-50, 50], y=[-(printer_width/2+tray_clearance+rail_width/2),
                              printer_width/2+tray_clearance+rail_width/2])
            translate([x, y, -base_segment_height/2]) base_rail();
    color([0.35, 0.62, 0.64])
        for (y=[-(printer_width/2+tray_clearance+rail_width/2),
                 printer_width/2+tray_clearance+rail_width/2])
            translate([0, y, -base_segment_height-splice_thickness/2]) rail_splice();
    color([0.35, 0.62, 0.64])
        for (x=[-90, 90], y=[-(printer_width/2+tray_clearance+rail_width/2),
                              printer_width/2+tray_clearance+rail_width/2])
            translate([x, y, -base_segment_height-4]) anti_slip_foot();
    pi_x = printer_length/2 + pi_case_length/2 + tray_clearance + 2*rail_width + 27;
    pi_rail_y = pi_case_width/2 + rail_width/2 + 3;
    color([0.22, 0.48, 0.55])
        for (x=[pi_x-50, pi_x+50], y=[-pi_rail_y, pi_rail_y])
            translate([x, y, -base_segment_height/2]) base_rail();
    color([0.35, 0.62, 0.64])
        for (y=[-pi_rail_y, pi_rail_y])
            translate([pi_x, y, -base_segment_height-splice_thickness/2]) rail_splice();
    color([0.35, 0.62, 0.64])
        for (x=[pi_x-90, pi_x+90], y=[-pi_rail_y, pi_rail_y])
            translate([x, y, -base_segment_height-4]) anti_slip_foot();
    color([0.72, 0.53, 0.26])
        translate([pi_x, 0, 10])
            pi_cradle();
    color([0.77, 0.42, 0.22])
        for (y=[-printer_width/2-38, printer_width/2+38])
            translate([0, y, 15]) cable_guide();
    color([0.75, 0.64, 0.32])
        translate([-printer_length/2-rail_width-34, -printer_width/2-30, 8])
            stand_cable_interface();
    if (mic_holder_enabled)
        color([0.43, 0.58, 0.36])
            translate([-printer_length/2 - rail_width - 40, 0, 0]) mic_holder();
    color([0.55, 0.54, 0.65])
        for (x=[-printer_length/2-tray_clearance-rail_width/2,
                 printer_length/2+tray_clearance+rail_width/2],
             y=[-printer_width/2, printer_width/2])
            translate([x, y, rail_height])
                rotate([0, 0, x>0 ? 180 : 0]) printer_stop();

    if (show_visual_placeholders) {
        printer_placeholder();
        pi_case_placeholder();
    }
}

if (part == "printer_tray") printer_tray();
else if (part == "printer_stop") printer_stop();
else if (part == "base_rail") base_rail();
else if (part == "rail_splice") rail_splice();
else if (part == "anti_slip_foot") anti_slip_foot();
else if (part == "pi_cradle") pi_cradle();
else if (part == "cable_guide") cable_guide();
else if (part == "stand_cable_interface") stand_cable_interface();
else if (part == "mic_holder") mic_holder();
else if (part == "fit_coupon") fit_coupon();
else if (part == "assembly_preview") exploded_preview();
else assert(false, str("Unknown part selector: ", part));
