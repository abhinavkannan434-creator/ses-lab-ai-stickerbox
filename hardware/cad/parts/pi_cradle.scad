module pi_cradle() {
    // Four low corner rails and tabs leave the existing ventilated case open.
    // This is a separate removable module; the enclosure is not represented.
    outer_l = pi_case_length + 2*(rail_width+3);
    outer_w = pi_case_width + 2*(rail_width+3);
    inner_l = pi_case_length;
    inner_w = pi_case_width;
    rail_z = 4;

    difference() {
        union() {
            for (y=[-outer_w/2+rail_width/2, outer_w/2-rail_width/2])
                translate([0, y, rail_z/2])
                    rounded_block([outer_l, rail_width, rail_z]);
            for (x=[-outer_l/2+rail_width/2, outer_l/2-rail_width/2])
                translate([x, 0, rail_z/2])
                    rounded_block([rail_width, inner_w, rail_z]);
            for (x=[-inner_l/2, inner_l/2], y=[-inner_w/2, inner_w/2])
                translate([x, y, 7])
                    rounded_block([8, 8, 10]);
        }
        for (x=[-outer_l/3, outer_l/3], y=[-outer_w/2+rail_width/2, outer_w/2-rail_width/2])
            translate([x, y, rail_z/2])
                rotate([90, 0, 0])
                    slot_cut(strap_slot_length, strap_slot_width, rail_width+2);
        for (x=[-outer_l/2+rail_width/2, outer_l/2-rail_width/2], y=[-outer_w/3, outer_w/3])
            translate([x, y, rail_z/2])
                rotate([0, 90, 0])
                    slot_cut(strap_slot_length, strap_slot_width, rail_width+2);
        for (x=[-outer_l/2+8, outer_l/2-8], y=[-outer_w/2+8, outer_w/2-8])
            translate([x, y, 0])
                cylinder(d=fastener_clearance, h=rail_z+2, center=true, $fn=28);
        // Connect to its own removable pair of standard base rails; rails are
        // not joined to the printer tray and the Pi remains separately supported.
        for (x=[-50, 50], y=[-outer_w/2+rail_width/2, outer_w/2-rail_width/2])
            translate([x, y, rail_z/2])
                cylinder(d=fastener_clearance, h=rail_z+2, center=true, $fn=28);
    }
}
