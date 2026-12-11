// deCloud para Mac: janela nativa (WKWebView) em volta do app local.
// Ao abrir, liga o servidor (server.py) se ele ainda não estiver rodando e carrega a interface.
// Fixados e sincronizações ficam em dados/decloud.json; as contas, no rclone (~/.config/rclone).
import Cocoa
import WebKit

let pasta = Bundle.main.object(forInfoDictionaryKey: "DeCloudPasta") as? String ?? ""
let porta = 4531
let endereco = URL(string: "http://localhost:\(porta)/")!
let api = URL(string: "http://127.0.0.1:\(porta)/api/contas")!

func cor(_ hex: String) -> NSColor? {
  let limpo = hex.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "#", with: "")
  guard limpo.count == 6, let v = UInt32(limpo, radix: 16) else { return nil }
  return NSColor(srgbRed: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255,
                 blue: CGFloat(v & 255) / 255, alpha: 1)
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
  var window: NSWindow!
  var web: WKWebView!
  var servidor: Process?

  func applicationDidFinishLaunching(_ notification: Notification) {
    montarMenu()

    let config = WKWebViewConfiguration()
    config.applicationNameForUserAgent = "deCloudApp"
    config.userContentController.add(self, name: "tema")
    web = WKWebView(frame: .zero, configuration: config)
    web.uiDelegate = self
    web.navigationDelegate = self
    web.setValue(false, forKey: "drawsBackground")  // mostra o fundo da janela enquanto carrega

    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1320, height: 860),
                      styleMask: [.titled, .closable, .miniaturizable, .resizable],
                      backing: .buffered, defer: false)
    window.title = "deCloud"
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .hidden
    window.backgroundColor = cor("#0B0B0C")
    window.appearance = NSAppearance(named: .darkAqua)
    window.isReleasedWhenClosed = false
    window.minSize = NSSize(width: 760, height: 480)
    window.contentView = web
    window.center()
    window.setFrameAutosaveName("deCloud")
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)

    DistributedNotificationCenter.default().addObserver(
      forName: NSNotification.Name("AppleInterfaceThemeChangedNotification"), object: nil, queue: .main
    ) { [weak self] _ in self?.avisarTemaDoSistema() }

    ligarServidor { [weak self] ok in
      guard let self else { return }
      if ok {
        self.web.load(URLRequest(url: endereco))
      } else {
        self.web.loadHTMLString("""
          <body style="background:#0B0B0C;color:#F2F2F2;font:15px -apple-system;padding:60px">
          <h2>Não consegui ligar o deCloud</h2>
          <p>Confira se a pasta do app ainda existe:<br><code>\(pasta)</code></p></body>
          """, baseURL: nil)
      }
    }
  }

  // ---- servidor local ----

  func servidorRespondendo(_ pronto: @escaping (Bool) -> Void) {
    var req = URLRequest(url: api)
    req.timeoutInterval = 0.5
    URLSession.shared.dataTask(with: req) { _, resp, _ in
      pronto((resp as? HTTPURLResponse)?.statusCode == 200)
    }.resume()
  }

  func ligarServidor(_ fim: @escaping (Bool) -> Void) {
    servidorRespondendo { [weak self] ok in
      DispatchQueue.main.async {
        guard let self else { return }
        if ok { return fim(true) }  // já estava ligado (ex.: ligado pelo MCP)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        p.arguments = ["server.py"]
        p.currentDirectoryURL = URL(fileURLWithPath: pasta)
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return fim(false) }
        self.servidor = p
        self.esperar(tentativas: 40, fim)
      }
    }
  }

  func esperar(tentativas: Int, _ fim: @escaping (Bool) -> Void) {
    servidorRespondendo { [weak self] ok in
      DispatchQueue.main.asyncAfter(deadline: .now() + (ok ? 0 : 0.2)) {
        if ok { return fim(true) }
        if tentativas <= 0 { return fim(false) }
        self?.esperar(tentativas: tentativas - 1, fim)
      }
    }
  }

  // Desliga só o servidor que o próprio app ligou.
  func applicationWillTerminate(_ notification: Notification) {
    servidor?.terminate()
  }

  // Fechar a janela não encerra: clicar no ícone do Dock reabre.
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
    if !flag { window.makeKeyAndOrderFront(nil) }
    return true
  }

  // ---- ponte com a página ----

  // A página avisa a cor de fundo da skin, para a barra da janela acompanhar
  // (fundo claro, como a skin Papel, troca os botões da janela para o modo claro).
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    if message.name == "tema", let hex = message.body as? String, let c = cor(hex) {
      window.backgroundColor = c
      let claro = (c.redComponent * 0.299 + c.greenComponent * 0.587 + c.blueComponent * 0.114) > 0.6
      window.appearance = NSAppearance(named: claro ? .aqua : .darkAqua)
    }
  }

  // A janela tem aparência fixa, então a página não vê o claro/escuro do macOS sozinha:
  // o app avisa (para a skin Automática) ao carregar e quando o sistema muda.
  func avisarTemaDoSistema() {
    let escuro = UserDefaults.standard.string(forKey: "AppleInterfaceStyle") == "Dark"
    web.evaluateJavaScript("window.temaDoSistema && window.temaDoSistema('\(escuro ? "dark" : "light")')")
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    avisarTemaDoSistema()
  }

  func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
    let alerta = NSAlert()
    alerta.messageText = message
    alerta.runModal()
    completionHandler()
  }

  func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
    let alerta = NSAlert()
    alerta.messageText = message
    alerta.addButton(withTitle: "OK")
    alerta.addButton(withTitle: "Cancelar")
    completionHandler(alerta.runModal() == .alertFirstButtonReturn)
  }

  // Links para fora do app abrem no navegador.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if let url = action.request.url, let host = url.host, !["localhost", "127.0.0.1"].contains(host) {
      NSWorkspace.shared.open(url)
      return decisionHandler(.cancel)
    }
    decisionHandler(.allow)
  }

  // ---- menus (Cmd+Q, Cmd+C/V, Cmd+R…) ----

  @objc func recarregar(_ sender: Any?) { web.reload() }

  func montarMenu() {
    let principal = NSMenu()

    let app = NSMenu()
    app.addItem(withTitle: "Sobre o deCloud", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    app.addItem(.separator())
    app.addItem(withTitle: "Ocultar deCloud", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    app.addItem(withTitle: "Encerrar deCloud", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

    let editar = NSMenu(title: "Editar")
    editar.addItem(withTitle: "Desfazer", action: Selector(("undo:")), keyEquivalent: "z")
    editar.addItem(withTitle: "Refazer", action: Selector(("redo:")), keyEquivalent: "z").keyEquivalentModifierMask = [.command, .shift]
    editar.addItem(.separator())
    editar.addItem(withTitle: "Recortar", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    editar.addItem(withTitle: "Copiar", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    editar.addItem(withTitle: "Colar", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    editar.addItem(withTitle: "Selecionar Tudo", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

    let ver = NSMenu(title: "Visualizar")
    ver.addItem(withTitle: "Recarregar", action: #selector(recarregar(_:)), keyEquivalent: "r").target = self
    ver.addItem(withTitle: "Tela Cheia", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]

    let janela = NSMenu(title: "Janela")
    janela.addItem(withTitle: "Minimizar", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    janela.addItem(withTitle: "Fechar", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

    for sub in [app, editar, ver, janela] {
      let item = NSMenuItem()
      item.submenu = sub
      principal.addItem(item)
    }
    NSApp.mainMenu = principal
    NSApp.windowsMenu = janela
  }
}

let aplicativo = NSApplication.shared
let delegado = AppDelegate()
aplicativo.delegate = delegado
aplicativo.setActivationPolicy(.regular)
aplicativo.run()
