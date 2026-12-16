"""Dual-in-line through-hole devices. Pin order is counterclockwise from the top."""
from functools import partial

from kit import box, cyl, label, mat, part, pin, wire

DEVICES = {
    "atmega328p-pu": ("ATmega328P-PU", "8-bit AVR MCU", 34.67,
        "https://www.microchip.com/en-us/product/atmega328p",
        "PC6/RESET PD0/RXD PD1/TXD PD2/INT0 PD3/INT1 PD4/T0 VCC GND PB6/XTAL1 PB7/XTAL2 "
        "PD5/T1 PD6/AIN0 PD7/AIN1 PB0/ICP1 PB1/OC1A PB2/SS PB3/MOSI PB4/MISO PB5/SCK AVCC "
        "AREF GND PC0/ADC0 PC1/ADC1 PC2/ADC2 PC3/ADC3 PC4/SDA PC5/SCL"),
    "ne555p": ("NE555P", "Timer", 9.59, "https://www.ti.com/lit/ds/symlink/ne555.pdf",
        "GND TRIG OUT RESET CONT THRES DISCH VCC"),
    "lm358p": ("LM358P", "Dual operational amplifier", 9.59, "https://www.ti.com/lit/ds/symlink/lm358.pdf",
        "1OUT 1IN- 1IN+ VCC- 2IN+ 2IN- 2OUT VCC+"),
    "l293d": ("L293D", "Dual H-bridge driver", 19.3, "https://www.ti.com/lit/ds/symlink/l293.pdf",
        "1,2EN 1A 1Y GND GND 2Y 2A VCC2 3,4EN 3A 3Y GND GND 4Y 4A VCC1"),
    "sn74hc595n": ("SN74HC595N", "Shift register", 19.3, "https://www.ti.com/lit/ds/symlink/sn74hc595.pdf",
        "QB QC QD QE QF QG QH GND QH' SRCLR SRCLK RCLK OE SER QA VCC"),
    "sn74hc00n": ("SN74HC00N", "Quad 2-input NAND", 19.05, "https://www.ti.com/lit/ds/symlink/sn74hc00.pdf",
        "1A 1B 1Y 2A 2B 2Y GND 3Y 3A 3B 4Y 4A 4B VCC"),
}


def dip(slug):
    name, function, length, url, pinout = DEVICES[slug]
    pins = pinout.split()
    count = len(pins)
    part(slug, name, "Integrated circuits", url,
         "Nominal package envelope, formed leads at seating plane. Ink is illustrative. "
         "Pin labels are abbreviated. Opposite rows are 7.62 mm apart.",
         package=f"PDIP-{count}", function=function, pitch=2.54, rowSpacing=7.62)
    plastic = mat("Graphite epoxy", "#282934", .05, .49)
    base = mat("Lower mold", "#191B27")
    plating = mat("Tin", "#C5CAD4", .79, .28)
    print_ink = "#D5D9DF"
    box("Lead frame surround", (0,0,1.27), (length-.12,6.19,1.76), base, .27)
    box("Molded casing", (0,0,2.42), (length,6.35,2.1), plastic, .29)
    # Wide shoulder transitions into a narrower lead below the molded package.
    for index, text in enumerate(pins):
        sign = -1 if index < count//2 else 1
        x = round((min(index, count-1-index)-(count//2-1)/2)*2.54, 3)
        y = sign * 3.81
        box("Shoulder", (x,sign*3.455,1.74), (1.32,.98,.25), plating, .08)
        box("Heel", (x,y,1.04), (1.32,.26,1.50), plating, .06)
        box("Contact", (x,y,-1.32), (.5,.25,3.55), plating, .045)
        kind = "ground" if text == "GND" else "power" if "VCC" in text else "signal"
        pin(str(index+1), (x,y,0), kind, label=text)
    cyl("Pin one mold", (-length/2+1.14,-2.05,3.469), .44, .01, base)
    cyl("Pin one", (-length/2+1.14,-2.05,3.482), .23, .02, print_ink)
    cyl("Index", (-length/2+.54,0,3.472), .50, .014, base)
    label(name, (.2,.36,3.49), min(1.85, (length-2.0)/(len(name)*.7)), print_ink)
    label("PDIP  " + str(count), (.22,-1.11,3.49), .76, "#9195A6")


MODELS = {slug: partial(dip, slug) for slug in DEVICES}
