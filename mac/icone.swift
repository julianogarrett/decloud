// Ícone do deCloud (1024 px): nuvem kumo vermelha com espirais sobre quadrado off-black.
// Uso: swift icone.swift <saida.png>
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let saida = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icone.png"
let lado = 1024
let ctx = CGContext(data: nil, width: lado, height: lado, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
// coordenadas com origem no topo, como no SVG
ctx.translateBy(x: 0, y: CGFloat(lado))
ctx.scaleBy(x: 1, y: -1)

func rgb(_ hex: UInt32) -> CGColor {
  CGColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}

// quadrado do ícone no grid da Apple: 824 px com cantos de ~185 px
let caixa = CGRect(x: 100, y: 100, width: 824, height: 824)
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: 10), blur: 28, color: CGColor(gray: 0, alpha: 0.3))
ctx.addPath(CGPath(roundedRect: caixa, cornerWidth: 185, cornerHeight: 185, transform: nil))
ctx.setFillColor(rgb(0x0B0B0C))
ctx.fillPath()
ctx.restoreGState()

// símbolo: nuvem kumo (Karakurenai) com contorno washi e dois espirais claros, mesma do SVG da marca
// (viewBox 100). Corpo = retângulo arredondado + três círculos; espirais = meios círculos encadeados.
let u = 824.0 / 100.0
func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: 100 + x * u, y: 100 + y * u) }
func nuvem() -> CGPath {
  let c = CGMutablePath()
  c.addPath(CGPath(roundedRect: CGRect(origin: p(14, 54), size: CGSize(width: 72 * u, height: 22 * u)),
                   cornerWidth: 11 * u, cornerHeight: 11 * u, transform: nil))
  for (x, y, r) in [(30.0, 56.0, 14.0), (50.0, 42.0, 18.0), (71.0, 54.0, 14.0)] {
    c.addEllipse(in: CGRect(origin: p(x - r, y - r), size: CGSize(width: 2 * r * u, height: 2 * r * u)))
  }
  return c
}
// espiral: cada trecho é (centro x, centro y, raio, ângulo inicial, ângulo final), ângulos do SVG (y para baixo)
func espiral(_ trechos: [(Double, Double, Double, Double, Double)]) -> CGPath {
  let c = CGMutablePath()
  var primeiro = true
  for (cx, cy, r, a0, a1) in trechos {
    for i in 0...48 {
      let t = (a0 + (a1 - a0) * Double(i) / 48) * .pi / 180
      let q = p(cx + r * cos(t), cy + r * sin(t))
      if primeiro { c.move(to: q); primeiro = false } else { c.addLine(to: q) }
    }
  }
  return c
}
let washi = rgb(0xF3EEE3)
ctx.addPath(nuvem()); ctx.setStrokeColor(washi); ctx.setLineWidth(9 * u); ctx.setLineJoin(.round); ctx.strokePath()
ctx.addPath(nuvem()); ctx.setFillColor(rgb(0xC91F37)); ctx.fillPath()
ctx.setLineCap(.round); ctx.setLineWidth(2.6 * u); ctx.setStrokeColor(washi)
ctx.addPath(espiral([(50, 44, 10, 0, -180), (46.5, 44, 6.5, 180, 0), (50, 44, 3, 0, -180)])); ctx.strokePath()
ctx.addPath(espiral([(72, 59, 7, 180, 360), (74.5, 59, 4.5, 0, 180), (72, 59, 2, 180, 360)])); ctx.strokePath()

let destino = CGImageDestinationCreateWithURL(URL(fileURLWithPath: saida) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destino, ctx.makeImage()!, nil)
CGImageDestinationFinalize(destino)
