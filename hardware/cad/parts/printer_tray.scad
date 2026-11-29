module printer_tray() {
    outer_l = printer_length + 2*tray_clearance + 2*rail_width;
    rail_y = printer_width/2 + tray_clearance + rail_width/2;
    rail_x = printer_length/2 + tray_clearance + rail_width/2;

    difference() {
        union() {
            for (y=[-rail_y, rail_y])
                translate([0, y, rail_height/2])
                    rounded_block([outer_l, rail_width, rail_height]);
            // Low return outside the -X body edge joins the two side rails.
            // The +X paper exit remains open; no plate spans the underside.
            translate([-outer_l/2 + tray_rib_width/2 + 1, 0, tray_rib_height/2])
                rounded_block([tray_rib_width, 2*rail_y, tray_rib_height], tray_rib_radius);
            // End supports are only corner lugs, leaving the center open for
            // the printer's paper exit/feed and full service sweep.
            for (x=[-rail_x, rail_x], y=[-printer_width/2, printer_width/2])
                translate([x, y, rail_height/2])
                    rounded_block([rail_width, rail_width, rail_height]);

            for (i=[0:len(printer_feet)-1]) {
                f=printer_feet[i];
                s=printer_foot_sizes[i];
                target_y = f[1] < 0 ? -rail_y : rail_y;
                translate([f[0], (f[1]+target_y)/2, tray_rib_height/2])
                    rounded_block([tray_rib_width, abs(target_y-f[1]), tray_rib_height],
                                  tray_rib_radius);
                translate([f[0], f[1], rail_height/2])
                    rounded_block([s[0]+foot_pad_extra, s[1]+foot_pad_extra,
                                   rail_height]);
            }
        }

        // Strap slots are through the two outer rails; use only soft,
        // adult-installed straps routed clear of all ports, vents and hot parts.
        for (x=[-printer_length/3, printer_length/3], y=[-rail_y, rail_y])
            translate([x, y, rail_height/2])
                rotate([90, 0, 0])
                    slot_cut(strap_slot_length, strap_slot_width, rail_width+2);

        // M4 attachment points for the pair of modular base rails.
        for (x=[-50, 50], y=[-rail_y, rail_y])
            translate([x, y, rail_height/2])
                cylinder(d=fastener_clearance, h=rail_height+2, center=true, $fn=28);

        // Vertical slots in the end cross-rails for the four adjustable stops.
        for (x=[-rail_x, rail_x], y=[-printer_width/2, printer_width/2])
            translate([x, y, rail_height/2])
                cylinder(d=fastener_clearance, h=rail_height+2, center=true, $fn=28);
    }
}

module printer_stop() {
    // One stop block slides on a tray cross-rail and is fixed by an M4 washer
    // and screw. Print four; do not tighten against a device until measured.
    difference() {
        union() {
            translate([0, 0, 2])
                rounded_block([stop_slot_length+8, rail_width+4, 4]);
            translate([2, 0, (3+stop_height)/2])
                rounded_block([8, rail_width+4, stop_height-3]);
        }
        translate([0, 0, 2])
            slot_cut(stop_slot_length, stop_slot_width, 6);
    }
}
