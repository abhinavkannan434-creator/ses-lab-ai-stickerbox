module cable_guide() {
    // Two low rounded rests are spaced from the measured cable bend radius.
    // They guide/strain-relieve only; they do not force the cable into a bend.
    support_offset = cable_min_bend_radius + 6;
    guide_length = 2*support_offset + 36;
    support_x = [-support_offset, support_offset];

    difference() {
        union() {
            rounded_block([guide_length, 28, 5]);
            for (x=support_x)
                translate([x, 0, 6])
                    rounded_block([12, 18, 9]);
        }
        for (x=support_x, y=[-7, 7])
            translate([x, y, 0])
                slot_cut(10, strap_slot_width, 7);
        for (x=[-support_offset-12, support_offset+12])
            translate([x, 0, 0])
                slot_cut(10, strap_slot_width, 7);
    }
}

module stand_cable_interface() {
    // Optional cable-management interface for a separately supported display
    // stand. It is not a monitor clamp or load-bearing display mount.
    difference() {
        rounded_block([28, 16, 8]);
        slot_cut(18, fastener_clearance, 10);
        translate([0, 0, 1])
            cube([18, 8, 8], center=true);
    }
}
