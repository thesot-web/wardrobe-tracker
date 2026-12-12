// Builds the Rerack logo assets from the two source images in assets/src.
// Run from the tracker folder:  swift tools/make_logo.swift
// Each output is one-colour: the brand green, with alpha taken from how far each pixel
// is from the cream background, so the art sits on any colour (and CSS masks can recolour it).
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct RGBA { var data: [UInt8]; let w: Int; let h: Int }

func load(_ path: String) -> RGBA {
    let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!
    let img = CGImageSourceCreateImageAtIndex(src, 0, nil)!
    let w = img.width, h = img.height
    var data = [UInt8](repeating: 0, count: w * h * 4)
    let ctx = CGContext(data: &data, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
    return RGBA(data: data, w: w, h: h)
}

func save(_ img: RGBA, _ path: String) {
    var d = img.data
    let ctx = CGContext(data: &d, width: img.w, height: img.h, bitsPerComponent: 8, bytesPerRow: img.w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let out = ctx.makeImage()!
    let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, out, nil)
    CGImageDestinationFinalize(dest)
}

// Background = average of the corners; ink = average of the darkest pixels.
func colours(_ s: RGBA) -> (bg: [Double], ink: [Double]) {
    var bg = [0.0, 0.0, 0.0], ink = [0.0, 0.0, 0.0], n = 0.0
    for (x, y) in [(5, 5), (s.w - 6, 5), (5, s.h - 6), (s.w - 6, s.h - 6)] {
        let i = (y * s.w + x) * 4
        for c in 0..<3 { bg[c] += Double(s.data[i + c]) / 4 }
    }
    for i in stride(from: 0, to: s.data.count, by: 4) {
        let l = 0.3 * Double(s.data[i]) + 0.59 * Double(s.data[i + 1]) + 0.11 * Double(s.data[i + 2])
        if l < 95 { for c in 0..<3 { ink[c] += Double(s.data[i + c]) }; n += 1 }
    }
    return (bg, ink.map { $0 / max(n, 1) })
}

// Alpha mask of the region (x0,y0)-(x1,y1) in source pixels, trimmed to the art and padded.
func extract(_ s: RGBA, _ r: (Int, Int, Int, Int), bg: [Double], ink: [Double], green: [UInt8], skip: (Int, Int, Int, Int)? = nil) -> RGBA {
    let dist = sqrt((0..<3).map { pow(bg[$0] - ink[$0], 2) }.reduce(0, +))
    func alpha(_ x: Int, _ y: Int) -> Double {
        if x < r.0 || x >= r.2 || y < r.1 || y >= r.3 { return 0 }
        if let k = skip, x >= k.0, x < k.2, y >= k.1, y < k.3 { return 0 }
        let i = (y * s.w + x) * 4
        let d = sqrt((0..<3).map { pow(bg[$0] - Double(s.data[i + $0]), 2) }.reduce(0, +))
        return min(1, max(0, (d / dist - 0.12) / 0.7))
    }
    var minX = r.2, minY = r.3, maxX = r.0, maxY = r.1
    for y in r.1..<r.3 { for x in r.0..<r.2 where alpha(x, y) > 0.35 {
        minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y) } }
    let pad = 6
    minX = max(0, minX - pad); minY = max(0, minY - pad); maxX = min(s.w - 1, maxX + pad); maxY = min(s.h - 1, maxY + pad)
    let w = maxX - minX + 1, h = maxY - minY + 1
    var out = [UInt8](repeating: 0, count: w * h * 4)
    for y in 0..<h { for x in 0..<w {
        let a = alpha(minX + x, minY + y), o = (y * w + x) * 4
        // premultiplied
        out[o] = UInt8(Double(green[0]) * a); out[o + 1] = UInt8(Double(green[1]) * a)
        out[o + 2] = UInt8(Double(green[2]) * a); out[o + 3] = UInt8(255 * a)
    } }
    return RGBA(data: out, w: w, h: h)
}

// Scale an image to fit a box, optionally centred on a filled rounded square.
func fit(_ img: RGBA, size: Int, inset: Double, bg: [UInt8]?, radius: Double) -> RGBA {
    var d = [UInt8](repeating: 0, count: size * size * 4)
    let ctx = CGContext(data: &d, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    if let bg = bg {
        ctx.setFillColor(CGColor(red: CGFloat(bg[0]) / 255, green: CGFloat(bg[1]) / 255, blue: CGFloat(bg[2]) / 255, alpha: 1))
        ctx.addPath(CGPath(roundedRect: CGRect(x: 0, y: 0, width: size, height: size), cornerWidth: radius, cornerHeight: radius, transform: nil))
        ctx.fillPath()
    }
    var src = img.data
    let sctx = CGContext(data: &src, width: img.w, height: img.h, bitsPerComponent: 8, bytesPerRow: img.w * 4,
                         space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let cg = sctx.makeImage()!
    let box = Double(size) * (1 - 2 * inset), k = min(box / Double(img.w), box / Double(img.h))
    let w = Double(img.w) * k, h = Double(img.h) * k
    ctx.draw(cg, in: CGRect(x: (Double(size) - w) / 2, y: (Double(size) - h) / 2, width: w, height: h))
    return RGBA(data: d, w: size, h: size)
}

func scaled(_ img: RGBA, height: Int) -> RGBA {
    let w = Int(Double(img.w) * Double(height) / Double(img.h))
    var d = [UInt8](repeating: 0, count: w * height * 4)
    let ctx = CGContext(data: &d, width: w, height: height, bitsPerComponent: 8, bytesPerRow: w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    var src = img.data
    let sctx = CGContext(data: &src, width: img.w, height: img.h, bitsPerComponent: 8, bytesPerRow: img.w * 4,
                         space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(sctx.makeImage()!, in: CGRect(x: 0, y: 0, width: w, height: height))
    return RGBA(data: d, w: w, h: height)
}

let lockup = load("assets/src/lockup.png"), walker = load("assets/src/mascot.jpg")
let (bg, ink) = colours(lockup)
let green = ink.map { UInt8(min(255, max(0, $0.rounded()))) }
print(String(format: "brand green #%02x%02x%02x", green[0], green[1], green[2]))

// Regions are in source pixels, measured from the top-left (bitmap memory is top-down).
func flip(_ s: RGBA, _ x0: Int, _ top: Int, _ x1: Int, _ bottom: Int) -> (Int, Int, Int, Int) { (x0, top, x1, bottom) }
// The wordmark starts just right of the head, below the cap brim: skip that corner.
let head = extract(lockup, flip(lockup, 140, 370, 420, 700), bg: bg, ink: ink, green: green, skip: flip(lockup, 388, 478, 420, 700))
let (bg2, ink2) = colours(walker)
let body = extract(walker, flip(walker, 240, 100, 760, 920), bg: bg2, ink: ink2, green: green)

save(scaled(head, height: 400), "assets/head.png")
// Cream head for the green nav bar.
save(scaled(extract(lockup, flip(lockup, 140, 370, 420, 700), bg: bg, ink: ink, green: [255, 253, 246], skip: flip(lockup, 388, 478, 420, 700)), height: 120), "assets/head-cream.png")
save(scaled(body, height: 720), "assets/mascot.png")
// Cream copy of the walking mascot for the green brand hero on Home and the landing page.
let creamInk: [UInt8] = [255, 253, 246]
save(scaled(extract(walker, flip(walker, 240, 100, 760, 920), bg: bg2, ink: ink2, green: creamInk), height: 720), "assets/mascot-cream.png")
let cream: [UInt8] = [251, 247, 236]
save(fit(head, size: 64, inset: 0.06, bg: cream, radius: 14), "assets/favicon.png")
save(fit(head, size: 180, inset: 0.1, bg: cream, radius: 0), "assets/apple-touch-icon.png")
print("head \(head.w)x\(head.h), mascot \(body.w)x\(body.h)")
