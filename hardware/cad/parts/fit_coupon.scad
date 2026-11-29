module fit_coupon() {
    // Open-sided set of test tongues and slots, labelled by clearance.
    // Print this first and measure the actual printed coupon.
    gaps = [0.15, 0.25, 0.35, 0.45, 0.55];
    pitch = 14;
    difference() {
        rounded_block([pitch*len(gaps)+4, 36, 5]);
        for (i=[0:len(gaps)-1]) {
            gap=gaps[i];
            translate([(i-(len(gaps)-1)/2)*pitch, 7, 0])
                cube([6+gap, 18, 7], center=true);
            translate([(i-(len(gaps)-1)/2)*pitch, -10, 0])
                cube([6, 12, 7], center=true);
            // Engrave the solid web, not free-standing text over the slot.
            translate([(i-(len(gaps)-1)/2)*pitch+6.6, 7, 2])
                rotate([0,0,90]) linear_extrude(height=1)
                    text(str(gap), size=3, halign="center", valign="center");
        }
    }
}
