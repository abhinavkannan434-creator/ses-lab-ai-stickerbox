module base_rail() {
    difference() {
        rounded_block([base_segment_length, base_segment_width, base_segment_height]);
        for (x=[-40, 0, 40])
            translate([x, 0, 0])
                cylinder(d=fastener_clearance, h=base_segment_height+2, center=true, $fn=28);
    }
}

module rail_splice() {
    difference() {
        rounded_block([splice_length, splice_width, splice_thickness]);
        for (x=[-10, 10])
            translate([x, 0, 0])
                slot_cut(12, fastener_clearance, splice_thickness+2);
    }
}

module anti_slip_foot() {
    // Pocket is sized for a separately sourced soft pad; no adhesive or pad is
    // supplied. Four pads support each independent base-rail pair.
    difference() {
        rounded_block([22, 22, 8]);
        translate([0, 0, -3]) cylinder(d=15, h=2.2, center=true, $fn=36);
        cylinder(d=fastener_clearance, h=10, center=true, $fn=28);
    }
}
