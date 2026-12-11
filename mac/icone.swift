// Ícone do deCloud (1024 px): nuvem vermelha com contorno claro sobre quadrado off-black.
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

// símbolo: nuvem vermelha (Karakurenai) com contorno washi, mesma do SVG da marca (viewBox 100):
// retângulo arredondado na base + três círculos. Contorno = as formas traçadas largas por baixo.
let u = 824.0 / 100.0
func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: 100 + x * u, y: 100 + y * u) }
func nuvem() -> CGPath {
  let c = CGMutablePath()
  c.addPath(CGPath(roundedRect: CGRect(origin: p(16, 50), size: CGSize(width: 68 * u, height: 24 * u)),
                   cornerWidth: 12 * u, cornerHeight: 12 * u, transform: nil))
  for (x, y, r) in [(34.0, 50.0, 15.0), (56.0, 41.0, 19.0), (73.0, 54.0, 12.0)] {
    c.addEllipse(in: CGRect(origin: p(x - r, y - r), size: CGSize(width: 2 * r * u, height: 2 * r * u)))
  }
  return c
}
ctx.addPath(nuvem()); ctx.setStrokeColor(rgb(0xF3EEE3)); ctx.setLineWidth(9 * u); ctx.setLineJoin(.round); ctx.strokePath()
ctx.addPath(nuvem()); ctx.setFillColor(rgb(0xF3EEE3)); ctx.fillPath()
// miolo vermelho: as formas sem contorno, recortadas para não pintar o contorno de dentro
ctx.addPath(nuvem()); ctx.setFillColor(rgb(0xC91F37)); ctx.fillPath()

let destino = CGImageDestinationCreateWithURL(URL(fileURLWithPath: saida) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destino, ctx.makeImage()!, nil)
CGImageDestinationFinalize(destino)
