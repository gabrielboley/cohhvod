// Draws the CohhVOD app icon and writes AppIcon.icns next to this script.
// Run: swift icon.swift   (build.sh bundles AppIcon.icns if it exists)

import Cocoa

func drawIcon(size: Int) -> NSBitmapImageRep {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let cg = NSGraphicsContext.current!.cgContext
    let s = CGFloat(size) / 1024                                 // design on a 1024 grid
    cg.scaleBy(x: s, y: s)

    // Body: macOS icon grid (824pt squircle-ish rounded rect, 100pt margin)
    let body = CGRect(x: 100, y: 100, width: 824, height: 824)
    let bodyPath = CGPath(roundedRect: body, cornerWidth: 185, cornerHeight: 185, transform: nil)

    cg.saveGState()
    cg.setShadow(offset: CGSize(width: 0, height: -10), blur: 24, color: NSColor.black.withAlphaComponent(0.45).cgColor)
    cg.addPath(bodyPath); cg.setFillColor(NSColor.black.cgColor); cg.fillPath()
    cg.restoreGState()

    cg.saveGState()
    cg.addPath(bodyPath); cg.clip()
    let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                          colors: [NSColor(white: 0.19, alpha: 1).cgColor, NSColor(white: 0.035, alpha: 1).cgColor] as CFArray,
                          locations: [0, 1])!
    cg.drawLinearGradient(grad, start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
    cg.restoreGState()

    cg.addPath(CGPath(roundedRect: body.insetBy(dx: 1.5, dy: 1.5), cornerWidth: 184, cornerHeight: 184, transform: nil))
    cg.setStrokeColor(NSColor(white: 1, alpha: 0.10).cgColor); cg.setLineWidth(3); cg.strokePath()

    // Chat bubble with a tail at the bottom-left
    let bubble = CGMutablePath()
    bubble.addRoundedRect(in: CGRect(x: 232, y: 352, width: 560, height: 400), cornerWidth: 120, cornerHeight: 120)
    bubble.move(to: CGPoint(x: 300, y: 380))
    bubble.addLine(to: CGPoint(x: 268, y: 262))
    bubble.addLine(to: CGPoint(x: 420, y: 360))
    bubble.closeSubpath()
    cg.addPath(bubble); cg.setFillColor(NSColor(calibratedRed: 0.93, green: 0.93, blue: 0.94, alpha: 1).cgColor); cg.fillPath()

    // Play triangle knocked out of the bubble (optically centred, so nudged right)
    let c = CGPoint(x: 490, y: 552), r: CGFloat = 124
    let play = CGMutablePath()
    play.move(to: CGPoint(x: c.x + r, y: c.y))
    play.addLine(to: CGPoint(x: c.x - r / 2, y: c.y + r * 0.866))
    play.addLine(to: CGPoint(x: c.x - r / 2, y: c.y - r * 0.866))
    play.closeSubpath()
    cg.addPath(play); cg.setFillColor(NSColor(white: 0.07, alpha: 1).cgColor); cg.fillPath()

    NSGraphicsContext.restoreGraphicsState()
    return rep
}

let dir = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
let iconset = FileManager.default.temporaryDirectory.appendingPathComponent("AppIcon.iconset")
try? FileManager.default.removeItem(at: iconset)
try! FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)

for base in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let name = scale == 1 ? "icon_\(base)x\(base).png" : "icon_\(base)x\(base)@2x.png"
        let png = drawIcon(size: base * scale).representation(using: .png, properties: [:])!
        try! png.write(to: iconset.appendingPathComponent(name))
    }
}
try! drawIcon(size: 1024).representation(using: .png, properties: [:])!
    .write(to: dir.appendingPathComponent("AppIcon.png"))

let p = Process()
p.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
p.arguments = ["-c", "icns", iconset.path, "-o", dir.appendingPathComponent("AppIcon.icns").path]
try! p.run(); p.waitUntilExit()
print(p.terminationStatus == 0 ? "Wrote AppIcon.icns" : "iconutil failed")
