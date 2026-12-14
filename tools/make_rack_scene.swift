// Builds the rack scene (mascot + clothes rack) from the two Dreamina drafts in assets/src.
// Run from the tracker folder:  swift tools/make_rack_scene.swift
// Garments are cut out as separate layers and overlapped; hooks, jeans and shelf are drawn here.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
let cs = CGColorSpaceCreateDeviceRGB(), info = CGImageAlphaInfo.premultipliedLast.rawValue
struct Ink { let w: Int, h: Int; var a: [Float]
  init(_ path: String) {
    let img = CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!, 0, nil)!
    w = img.width; h = img.height
    var px = [UInt8](repeating: 0, count: w*h*4)
    CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w*4, space: cs, bitmapInfo: info)!.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
    a = (0..<w*h).map { min(1, max(0, (200 - Float(px[$0*4])) / 140)) }
  }
  func at(_ x: Int, _ y: Int) -> Float { x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y*w+x] } }
let main = Ink("assets/src/rack-source.jpg"), second = Ink("assets/src/rack-source-shirt.jpg")
let OX = 1060, OY = 340                                   // all coordinates below are relative to this point
func I(_ x: Int, _ y: Int) -> Float { main.at(x+OX, y+OY) }
func J(_ x: Int, _ y: Int) -> Float { second.at(x+1560, y+OY) }

// White interior from seed points, grown by one outline width = the garment without its neighbours.
func cover(_ src: (Int,Int) -> Float, _ w: Int, _ seeds: [(Int,Int)], top: Int, left: Int, grow: Float) -> (Int,Int) -> Float {
  let h = 700; var ins = [Bool](repeating: false, count: w*h), st = seeds
  while let (x,y) = st.popLast() {
    if x < left || y < top || x >= w || y >= h || ins[y*w+x] || src(x,y) > 0.5 { continue }
    ins[y*w+x] = true; st += [(x+1,y),(x-1,y),(x,y+1),(x,y-1)] }
  return { x, y in var b = Float(99)
    for dy in -14...14 { for dx in -14...14 { let X = x+dx, Y = y+dy
      if X >= 0, Y >= 0, X < w, Y < h, ins[Y*w+X] { b = min(b, sqrt(Float(dx*dx+dy*dy))) } } }
    return min(1, max(0, grow - b)) } }

let CW = 3456, CH = 1944, SX = 222, SY = 255
var out = [Float](repeating: 0, count: CW*CH)
// Animation layers (assets/rack/*.png), back to front. Each keeps its own ink plus a silhouette that is
// opaque green, so a piece still hides what is behind it when it moves.
let layerNames = ["base", "jeans", "shirt", "hoodie", "jacket", "arm-tee", "head"]
let BASE = 0, JEANS = 1, SHIRT = 2, HOOD = 3, JACKET = 4, ARM = 5, HEAD = 6
var cur = BASE
var LI = [[Float]](repeating: [Float](repeating: 0, count: CW*CH), count: layerNames.count), LA = LI
func put(_ x: Int, _ y: Int, _ v: Float, sil: Float = 1) { let X = x+OX+SX, Y = y+OY+SY
  if X >= 0, Y >= 0, X < CW, Y < CH { let i = Y*CW+X; out[i] = v; LI[cur][i] = v; LA[cur][i] = sil } }
func paint(_ v: Float, _ body: (CGContext) -> Void) {
  var g = [UInt8](repeating: 0, count: CW*CH)
  g.withUnsafeMutableBytes { p in
    let c = CGContext(data: p.baseAddress!, width: CW, height: CH, bitsPerComponent: 8, bytesPerRow: CW, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
    c.translateBy(x: CGFloat(OX+SX), y: CGFloat(CH-OY-SY)); c.scaleBy(x: 1, y: -1)
    c.setFillColor(gray: 1, alpha: 1); c.setStrokeColor(gray: 1, alpha: 1); c.setLineCap(.round); c.setLineJoin(.round); c.setLineWidth(11); body(c) }
  for i in 0..<g.count where g[i] > 0 { let t = Float(g[i])/255; out[i] = out[i]*(1-t) + v*t
    LI[cur][i] = LI[cur][i]*(1-t) + v*t; if v == 0 { LA[cur][i] = max(LA[cur][i], t) } } }
func P(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

// Place a cut-out: its silhouette (gaps in the line work closed, then filled) hides what is behind it.
func layer(_ x0: Int, _ x1: Int, _ y0: Int, _ y1: Int, dx: Int, _ f: (Int,Int) -> Float) {
  let m = 12, w = x1-x0+2*m, hh = y1-y0+2*m, r = 6
  var k = [Float](repeating: 0, count: w*hh)
  for y in y0..<y1 { for x in x0..<x1 { k[(y-y0+m)*w+x-x0+m] = f(x,y) } }
  func grow(_ b: [Bool]) -> [Bool] { var o = b
    for y in 0..<hh { for x in 0..<w where b[y*w+x] { for dy in -r...r { for dx in -r...r where dx*dx+dy*dy <= r*r {
      let X = x+dx, Y = y+dy; if X >= 0, Y >= 0, X < w, Y < hh { o[Y*w+X] = true } } } } }; return o }
  let fat = grow(k.map { $0 > 0.5 })
  var outside = [Bool](repeating: false, count: w*hh), st = [(0,0)]
  while let (x,y) = st.popLast() { if x < 0 || y < 0 || x >= w || y >= hh || outside[y*w+x] || fat[y*w+x] { continue }
    outside[y*w+x] = true; st += [(x+1,y),(x-1,y),(x,y+1),(x,y-1)] }
  let clear = grow(outside)
  for y in 0..<hh { for x in 0..<w { let i = y*w+x
    if !clear[i] { put(x+x0-m+dx, y+y0-m, k[i]) } else if k[i] > 0 {
      let j = (y+y0-m+OY+SY)*CW + x+x0-m+dx+OX+SX; out[j] = max(out[j], k[i]); LI[cur][j] = max(LI[cur][j], k[i]) } } } }

// Placement (dx per garment)
let dHood = 33, dShirt = 553, dJack = 158, dPost = 317, jeansL: CGFloat = 1110
// --- character, left post, t-shirt. Head and the arm holding the tee go to their own layers.
func cutY(_ x: Int) -> Float {                                  // just under the jaw, above the collar
  let pts: [(Float,Float)] = [(-470,160),(-330,160),(-272,165),(-200,172),(-142,173),(-90,170),(30,165)]
  let X = Float(x); if X <= pts[0].0 { return pts[0].1 }
  for k in 1..<pts.count where X <= pts[k].0 { let (a,b) = (pts[k-1], pts[k]); return a.1 + (b.1-a.1)*(X-a.0)/(b.0-a.0) }
  return pts.last!.1 }
func isHead(_ x: Int, _ y: Int) -> Bool { Float(y) < cutY(x) && (x < 30 || y < 25) }
func isArm(_ x: Int, _ y: Int) -> Bool {                        // right of the sleeve cuff; the post stays behind it
  if isHead(x,y) { return false }
  if x >= 100 && y >= 130 && y < 660 { return true }
  if x >= 30 && x < 92 { return Float(y) >= 224 - Float(x-50)/2 && Float(y) <= 336 - Float(x-50)*12/28 }   // where the arm crosses the post
  return y >= 185 && y < 380 && Float(x) > cuffX(y) }
func cuffX(_ y: Int) -> Float { -32 + Float(y-240) * -28/97 + 2 }
for y in -OY..<(main.h-OY) { for x in -OX..<300 where !(x >= 226 && x < 310 && y >= 40 && y < 160) {
  cur = isHead(x,y) ? HEAD : isArm(x,y) ? ARM : BASE; put(x, y, I(x,y), sil: 0) } }
cur = BASE
for y in 195...355 { for x in 30..<92 { let X = x+OX+SX, Y = y+OY+SY; LI[BASE][Y*CW+X] = I(x,150) } }   // post behind the arm
// --- right post
for y in 20..<(main.h-OY) { for x in (y > 930 ? 970 : 1030)..<1125 { put(x+dPost, y, I(x,y)) } }
// --- shelf with folded clothes and shoe boxes
let R0: CGFloat = 79, R1 = CGFloat(1033+dPost)
paint(1) { c in for y: CGFloat in [893,919] { c.setLineCap(.butt); c.move(to: P(R0,y)); c.addLine(to: P(R1+3,y)); c.strokePath() } }
func block(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ hh: CGFloat, _ r: CGFloat, solid: Bool) {
  paint(1) { c in c.addPath(CGPath(roundedRect: CGRect(x: x, y: y, width: w, height: hh), cornerWidth: r, cornerHeight: r, transform: nil)); c.fillPath() }
  if !solid { paint(0) { c in c.addPath(CGPath(roundedRect: CGRect(x: x+11, y: y+11, width: w-22, height: hh-22), cornerWidth: max(2,r-11), cornerHeight: max(2,r-11), transform: nil)); c.fillPath() } } }
var sy: CGFloat = 888
for (i, w) in [(0,CGFloat(270)),(1,250),(2,262)] {           // folded stack
  sy -= 50; let x = 150 + (270-w)/2 + (i == 1 ? 6 : 0)
  block(x, sy, w, i == 0 ? 50 : 55, 24, solid: i % 2 == 0)
  paint(i % 2 == 0 ? 0 : 1) { c in c.setLineWidth(7); c.move(to: P(x+34,sy+27)); c.addLine(to: P(x+w-70,sy+27)); c.strokePath() } }
for (x, y, w) in [(CGFloat(500),CGFloat(790),CGFloat(240)),(790,790,240)] {  // shoe boxes
  block(x, y+30, w, 68, 5, solid: false); block(x-10, y, w+20, 42, 6, solid: true)
  paint(1) { c in c.addPath(CGPath(roundedRect: CGRect(x: x+w/2-32, y: y+53, width: 64, height: 20), cornerWidth: 10, cornerHeight: 10, transform: nil)); c.fillPath() } }

// --- jeans, drawn to match his own
cur = JEANS
let j = jeansL
func jeans(_ c: CGContext) {
  c.move(to: P(j+32,214)); c.addLine(to: P(j+178,214))
  c.addQuadCurve(to: P(j+204,790), control: P(j+202,400)); c.addLine(to: P(j+118,790))
  c.addLine(to: P(j+105,400)); c.addLine(to: P(j+92,790)); c.addLine(to: P(j+6,790))
  c.addQuadCurve(to: P(j+32,214), control: P(j+8,400)); c.closePath() }
paint(0) { c in jeans(c); c.fillPath() }
paint(1) { c in jeans(c); c.strokePath()
  c.move(to: P(j+29,250)); c.addLine(to: P(j+181,250)); c.strokePath()
  c.move(to: P(j+105,250)); c.addLine(to: P(j+105,400)); c.strokePath()
  c.setLineWidth(8)
  c.move(to: P(j+62,252)); c.addQuadCurve(to: P(j+24,306), control: P(j+60,300)); c.strokePath()
  c.move(to: P(j+148,252)); c.addQuadCurve(to: P(j+186,306), control: P(j+150,300)); c.strokePath()
  c.setLineWidth(11)
  for s: CGFloat in [0,112] { c.addPath(CGPath(roundedRect: CGRect(x: j+s, y: 742, width: 98, height: 56), cornerWidth: 12, cornerHeight: 12, transform: nil)); c.fillPath() } }
paint(0) { c in for s: CGFloat in [0,112] { c.addPath(CGPath(roundedRect: CGRect(x: j+s+11, y: 753, width: 76, height: 34), cornerWidth: 5, cornerHeight: 5, transform: nil)); c.fillPath() } }
paint(1) { c in c.setLineWidth(7); c.setLineDash(phase: 0, lengths: [13,17])
  c.move(to: P(j+44,330)); c.addQuadCurve(to: P(j+30,725), control: P(j+34,500)); c.strokePath()
  c.move(to: P(j+166,330)); c.addQuadCurve(to: P(j+180,725), control: P(j+176,500)); c.strokePath()
  c.setLineDash(phase: 0, lengths: []); c.setLineWidth(11)
  // clip hanger
  c.move(to: P(j+30,186)); c.addLine(to: P(j+180,186)); c.strokePath()
  for x: CGFloat in [44,150] { c.fill(CGRect(x: j+x, y: 178, width: 17, height: 46)) } }

cur = BASE
// --- button-up shirt from the other draft (x from 0), left sleeve mirrored
let sh = cover(J, 420, [(220,330),(310,380),(150,380),(155,210),(225,210),(310,610)], top: 130, left: 60, grow: 11.5)
func shirtR(_ x: Int, _ y: Int) -> Float {
  if y > 478 && y < 545 && x > 220 && x < 271 { return 0 }          // no pocket on this one
  if y < 290 && x >= 128 && x <= 262 { return J(x,y) }
  return J(x,y)*sh(x,y) }
func shirt(_ x: Int, _ y: Int) -> Float {
  if (x < 126 && y < 225) || (x > 86 && x < 126 && y > 238) || (x < 160 && y > 570) || (x > 262 && y > 570) { return 0 }   // redrawn below or hidden
  if x >= (y < 225 ? 122 : (y < 290 ? 126 : 142)) { return shirtR(x,y) }
  return shirtR(380-x, y > 570 && x > 90 ? y + (x-90)*8/52 : y) }
cur = SHIRT
layer(14, 370, 160, 660, dx: dShirt, shirt)
paint(1) { c in let d = CGFloat(dShirt); c.move(to: P(70+d,235)); c.addLine(to: P(152+d,181)); c.strokePath()
  c.move(to: P(90+d,596)); c.addQuadCurve(to: P(164+d,603), control: P(125+d,598)); c.strokePath()
  c.move(to: P(273+d,560)); c.addLine(to: P(272+d,606)); c.addLine(to: P(258+d,609)); c.strokePath() }
// --- hoodie, hidden left sleeve mirrored from the right
func hood(_ x: Int, _ y: Int) -> Float {
  if x > 588 && y < 246 { return 0 }
  if x > 385 && x < 397 && y > 590 && y < 612 { return 0 }
  if y < 225 { return x >= 383 ? I(x,y) : 0 }
  if y < 262 { return x >= 400 ? I(x,y) : min(1, max(0, Float(x) - 385 + Float(y-212))) }
  if y >= 460 && y < 548 && x >= 396 && x < 434 { return I(935-x,y) }
  return x >= (y < 415 ? 415 : 396) ? I(x,y) : I(935-x,y) }
cur = HOOD
layer(285, 648, 160, 660, dx: dHood, hood)
let h = CGFloat(dHood)
paint(1) { c in
  c.move(to: P(386+h,208)); c.addQuadCurve(to: P(324+h,294), control: P(334+h,228)); c.addLine(to: P(338+h,262)); c.addLine(to: P(392+h,262)); c.addLine(to: P(390+h,235)); c.closePath(); c.fillPath()
  c.move(to: P(580+h,210)); c.addQuadCurve(to: P(607+h,290), control: P(600+h,232)); c.addLine(to: P(598+h,262)); c.addLine(to: P(570+h,236)); c.closePath(); c.fillPath() }
// --- jacket
cur = JACKET
layer(666, 1026, 160, 660, dx: dJack) { x, y in I(x,y) }
// --- t-shirt, in front of everything
let tee = cover(I, 480, [(260,450),(380,388)], top: 170, left: 100, grow: 12.5)
func teeInk(_ x: Int, _ y: Int) -> Float { y >= 420 && y < 584 && x >= 343 && x < 380 ? 0 : (x < 308 ? I(x,y) : I(x,y)*tee(x,y)) }
for y in 160..<640 { for x in 300..<430 { let t = tee(x,y); if t > 0 || (x < 308 && y < 205) {
  let o = x+OX+SX + (y+OY+SY)*CW; let v = teeInk(x,y); out[o] = (x < 308 && y < 205) ? max(v, out[o]*(1-t)) : out[o]*(1-t) + v
  if x < 308 && y < 205 { LI[ARM][o] = max(v, LI[ARM][o]*(1-t)) } else { LI[ARM][o] = LI[ARM][o]*(1-t) + v; LA[ARM][o] = max(LA[ARM][o], t) } } } }
cur = ARM
paint(1) { c in c.move(to: P(357,414)); c.addLine(to: P(362,586)); c.strokePath() }
// --- rail, then hooks that go over it: the front passes in front, the tip comes round behind and shows below
cur = BASE
for y in 60..<125 { for x in 300..<(1031+dPost) { put(x, y, I(350,y)) } }
for y in 40..<160 { for x in 226..<310 { put(x, y, y >= 60 && y < 125 ? I(350,y) : 0) } }
for (hx, hl) in [(CGFloat(262), ARM), (478+h, HOOD), (192+CGFloat(dShirt), SHIRT), (850+CGFloat(dJack), JACKET), (j+105, JEANS)] {
  cur = hl
  func front(_ c: CGContext) { c.move(to: P(hx+34,72)); c.addLine(to: P(hx+34,104)); c.addCurve(to: P(hx,150), control1: P(hx+34,132), control2: P(hx,126)); c.addLine(to: P(hx,hx > 1150 ? 186 : 172)); c.strokePath() }
  paint(0) { c in c.setLineWidth(23); c.setLineCap(.butt); c.move(to: P(hx+34,70)); c.addLine(to: P(hx+34,119)); c.strokePath() }
  paint(1) { c in
    c.move(to: P(hx-26,79)); c.addArc(center: P(hx+4,70), radius: 30, startAngle: .pi, endAngle: 0, clockwise: false); c.strokePath()   // over the top
    front(c)
    c.move(to: P(hx-26,112)); c.addLine(to: P(hx-26,131)); c.strokePath() }                                    // tip below the bar
}

func save(_ fg: [CGFloat], _ bg: [CGFloat], _ path: String) {
  var d = [UInt8](repeating: 255, count: CW*CH*4)
  for i in 0..<CW*CH { let t = CGFloat(out[i]); for c in 0..<3 { d[i*4+c] = UInt8(fg[c]*t + bg[c]*(1-t)) } }
  let ctx = CGContext(data: &d, width: CW, height: CH, bitsPerComponent: 8, bytesPerRow: CW*4, space: cs, bitmapInfo: info)!
  let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dst, ctx.makeImage()!, nil); CGImageDestinationFinalize(dst) }
save([37,100,75], [251,247,236], "assets/src/rack-scene.png")
save([255,253,246], [37,100,75], "assets/src/rack-scene-on-green.png")
// Transparent cream copy, trimmed to the art, for the green hero on the landing page and Home.
do {
  var x0 = CW, x1 = 0, y0 = CH, y1 = 0
  for y in 0..<CH { for x in 0..<CW where out[y*CW+x] > 0.3 { x0 = min(x0,x); x1 = max(x1,x); y0 = min(y0,y); y1 = max(y1,y) } }
  x0 -= 4; y0 -= 4; x1 += 4; y1 += 4
  var d = [UInt8](repeating: 0, count: CW*CH*4)
  for i in 0..<CW*CH { let t = out[i]; d[i*4] = UInt8(255*t); d[i*4+1] = UInt8(253*t); d[i*4+2] = UInt8(246*t); d[i*4+3] = UInt8(255*t) }
  let full = CGContext(data: &d, width: CW, height: CH, bitsPerComponent: 8, bytesPerRow: CW*4, space: cs, bitmapInfo: info)!.makeImage()!
  let art = full.cropping(to: CGRect(x: x0, y: y0, width: x1-x0+1, height: y1-y0+1))!
  let w = 1600, hh = Int((Double(w) * Double(art.height) / Double(art.width)).rounded())
  let c = CGContext(data: nil, width: w, height: hh, bitsPerComponent: 8, bytesPerRow: w*4, space: cs, bitmapInfo: info)!
  c.interpolationQuality = .high; c.draw(art, in: CGRect(x: 0, y: 0, width: w, height: hh))
  let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "assets/rack-scene-cream.png") as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dst, c.makeImage()!, nil); CGImageDestinationFinalize(dst)
  print("hero art \(w)x\(hh)")
  rackLayers(x0, y0, art.width, art.height, w, hh) }

// Fill the inside of a cut-out piece (head, arm + tee): everything in its region the outside can't reach.
// barrier: where the piece was cut from the body; the outside can't flood in through there.
func solidify(_ L: Int, _ x0: Int, _ x1: Int, _ y0: Int, _ y1: Int, _ inR: (Int,Int) -> Bool, barrier: (Int,Int) -> Bool) {
  let w = x1-x0, hh = y1-y0, r = 6
  func at(_ x: Int, _ y: Int) -> Int { (y+OY+SY)*CW + x+OX+SX }
  var fat = [Bool](repeating: false, count: w*hh), wall = fat, mine = fat
  for y in y0..<y1 { for x in x0..<x1 { let k = (y-y0)*w+x-x0; wall[k] = barrier(x,y); mine[k] = inR(x,y)
    if LI[L][at(x,y)] > 0.5 { for dy in -r...r { for dx in -r...r where dx*dx+dy*dy <= r*r {
      let X = x-x0+dx, Y = y-y0+dy; if X >= 0, Y >= 0, X < w, Y < hh { fat[Y*w+X] = true } } } } } }
  var outside = [Bool](repeating: false, count: w*hh), st: [(Int,Int)] = []
  for x in 0..<w { st += [(x,0),(x,hh-1)] }; for y in 0..<hh { st += [(0,y),(w-1,y)] }
  while let (x,y) = st.popLast() { if x < 0 || y < 0 || x >= w || y >= hh { continue }; let k = y*w+x
    if outside[k] || fat[k] || wall[k] { continue }; outside[k] = true; st += [(x+1,y),(x-1,y),(x,y+1),(x,y-1)] }
  var clear = outside
  for y in 0..<hh { for x in 0..<w where outside[y*w+x] { for dy in -r...r { for dx in -r...r where dx*dx+dy*dy <= r*r {
    let X = x+dx, Y = y+dy; if X >= 0, Y >= 0, X < w, Y < hh { clear[Y*w+X] = true } } } } }
  for y in y0..<y1 { for x in x0..<x1 where mine[(y-y0)*w+x-x0] && !clear[(y-y0)*w+x-x0] { LA[L][at(x,y)] = 1 } } }

// Write each layer at the hero's crop and size, check they stack back into the still, print the pivots.
func rackLayers(_ cx: Int, _ cy: Int, _ cw: Int, _ ch: Int, _ w: Int, _ hh: Int) {
  solidify(HEAD, -470, 140, -300, 200, { x, y in isHead(x,y) }, barrier: { x, y in x < 30 && Float(y) >= cutY(x) })
  solidify(ARM, -100, 460, 120, 680, { x, y in isArm(x,y) || (x >= 226 && x < 460 && y >= 30 && y < 200) },
           barrier: { x, y in y >= 185 && y < 380 && Float(x) <= cuffX(y) })
  try? FileManager.default.createDirectory(atPath: "assets/rack", withIntermediateDirectories: true)
  var comp = [Float](repeating: 0, count: CW*CH), worst: Float = 0, off = 0
  for (L, name) in layerNames.enumerated() {
    var d = [UInt8](repeating: 0, count: CW*CH*4)
    for i in 0..<CW*CH { let k = LI[L][i], a = L == BASE ? k : max(LA[L][i], k)
      if a <= 0 { continue }; comp[i] = comp[i]*(1-a) + k
      let g: [Float] = [37,100,75], c: [Float] = [255,253,246]
      for ch in 0..<3 { d[i*4+ch] = UInt8(min(255, (c[ch]*k + g[ch]*(a-k)).rounded())) }; d[i*4+3] = UInt8((255*a).rounded()) }
    let full = CGContext(data: &d, width: CW, height: CH, bitsPerComponent: 8, bytesPerRow: CW*4, space: cs, bitmapInfo: info)!.makeImage()!
    let c = CGContext(data: nil, width: w, height: hh, bitsPerComponent: 8, bytesPerRow: w*4, space: cs, bitmapInfo: info)!
    c.interpolationQuality = .high; c.draw(full.cropping(to: CGRect(x: cx, y: cy, width: cw, height: ch))!, in: CGRect(x: 0, y: 0, width: w, height: hh))
    let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "assets/rack/\(name).png") as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dst, c.makeImage()!, nil); CGImageDestinationFinalize(dst) }
  for i in 0..<CW*CH { let e = abs(comp[i]-out[i]); worst = max(worst, e); if e > 0.25 { off += 1 } }
  print("layers restack: max diff \(worst), pixels off \(off)")
  let s = Double(w) / Double(cw)
  func vb(_ name: String, _ x: CGFloat, _ y: CGFloat) {
    print(name, String(format: "%.0fpx %.0fpx", (Double(x) + Double(OX+SX-cx)) * s, (Double(y) + Double(OY+SY-cy)) * s)) }
  vb("neck", -205, 172); vb("shoulder", -46, 290)
  for (n, hx) in [("hoodie", 478+h), ("shirt", 192+CGFloat(dShirt)), ("jacket", 850+CGFloat(dJack)), ("jeans", j+105)] { vb(n, hx+4, 70) } }
