module mic_holder() {
    // Optional stand-alone microphone collar module. Its displayed diameter is
    // provisional; measure the microphone and use a soft liner. No cable is
    // clamped and no assumed GPIO/audio wiring is implied.
    collar_h = 8;
    holder_h = 36;
    inner_d = mic_body_diameter + 2;
    outer_d = inner_d + 10;
    post_x = outer_d/2 + 5;

    difference() {
        union() {
            translate([0, 0, collar_h/2])
                cylinder(d=outer_d, h=collar_h, center=true, $fn=48);
            translate([post_x, 0, holder_h/2])
                rounded_block([20, 12, holder_h]);
            translate([post_x/2, 0, holder_h-2])
                rounded_block([post_x+12, 18, 5]);
        }
        translate([0, 0, collar_h/2])
            cylinder(d=inner_d, h=collar_h+2, center=true, $fn=48);
        translate([0, 0, collar_h/2])
            cube([outer_d+2, 2, collar_h+2], center=true);
        translate([post_x/2, 0, holder_h-2])
            rotate([90, 0, 0])
                slot_cut(12, fastener_clearance, 20);
    }
}
