// Render page 1 of a shipping-label PDF to a PNG, trimmed to the printed area, so the
// Ship page can show the QR full screen on a phone.  swift tools/pdf_label.swift in.pdf out.png
import Foundation
import PDFKit
import AppKit

let args = CommandLine.arguments
guard args.count == 3, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])), let page = doc.page(at: 0) else {
    FileHandle.standardError.write("usage: pdf_label.swift in.pdf out.png\n".data(using: .utf8)!); exit(1)
}
let box = page.bounds(for: .mediaBox), scale: CGFloat = 4
let w = Int(box.width * scale), h = Int(box.height * scale)
let cs = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs,
                          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { exit(1) }
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
ctx.scaleBy(x: scale, y: scale); ctx.translateBy(x: -box.minX, y: -box.minY)
page.draw(with: .mediaBox, to: ctx)
guard let full = ctx.makeImage(), let px = ctx.data?.assumingMemoryBound(to: UInt8.self) else { exit(1) }

// Bounding box of anything that isn't near-white (rows in memory run top to bottom).
var minX = w, minY = h, maxX = -1, maxY = -1
for y in 0..<h { for x in 0..<w {
    let i = (y * w + x) * 4
    if px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235 {
        if x < minX { minX = x }; if x > maxX { maxX = x }; if y < minY { minY = y }; if y > maxY { maxY = y }
    }
} }
var img = full
if maxX > minX && maxY > minY {
    let pad = Int(8 * scale)
    let r = CGRect(x: max(0, minX - pad), y: max(0, minY - pad),
                   width: min(w, maxX + pad) - max(0, minX - pad), height: min(h, maxY + pad) - max(0, minY - pad))
    img = full.cropping(to: r) ?? full
}
let rep = NSBitmapImageRep(cgImage: img)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
print(args[2], img.width, "x", img.height)
