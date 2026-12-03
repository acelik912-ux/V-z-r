import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../sfx.dart';
import '../state.dart';
import '../voice.dart';
import 'blok_life.dart';

/// Bozi'nin Macerası: 3D açık dünya macera. Oyun telefonun ekran kartında
/// (WebGL, three.js) çizilir; Flutter ses, hece soruları ve kayıtla ilgilenir.
class BoziScreen extends StatefulWidget {
  const BoziScreen({super.key});

  @override
  State<BoziScreen> createState() => _BoziScreenState();
}

class _BoziScreenState extends State<BoziScreen> {
  late final WebViewController web;
  bool ready = false;

  @override
  void initState() {
    super.initState();
    // konsol gibi yatay oynanır
    SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF8FD0FF))
      ..addJavaScriptChannel('Vizir', onMessageReceived: (m) => _onMessage(m.message))
      ..setNavigationDelegate(NavigationDelegate(onPageFinished: (_) => _boot()))
      ..loadFlutterAsset('assets/bozi/index.html');
  }

  Future<void> _boot() async {
    final save = game.bozi.isEmpty ? 'null' : jsonEncode(game.bozi);
    await web.runJavaScript('boot($save)');
    if (mounted) setState(() => ready = true);
  }

  Future<void> _onMessage(String m) async {
    final i = m.indexOf(':');
    if (i < 0) return;
    final kind = m.substring(0, i), data = m.substring(i + 1);
    switch (kind) {
      case 'say':
        Voice.say(data);
      case 'sfx':
        Sfx.play(data);
      case 'save':
        game.bozi = data;
        game.save();
      case 'music':
        if (data == 'on' || data == 'fly') {
          FlyMusic.start();
        } else {
          FlyMusic.stop();
        }
      case 'reward':
        game.addCoins(int.tryParse(data) ?? 0);
      case 'spell':
        final j = jsonDecode(data) as Map<String, dynamic>;
        final ok = await showDialog<bool>(
          context: context,
          builder: (_) => SpellDialog(
            parts: (j['parts'] as List).cast<String>(),
            emoji: j['emoji'] as String,
            title: j['title'] as String,
            speech: j['speech'] as String,
          ),
        );
        await web.runJavaScript('onSpell(${jsonEncode(j['id'])}, ${ok == true})');
    }
  }

  @override
  void dispose() {
    FlyMusic.stop();
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF8FD0FF),
      body: Stack(children: [
        Positioned.fill(child: WebViewWidget(controller: web)),
        if (!ready)
          const Positioned.fill(
            child: ColoredBox(
              color: Color(0xFF8FD0FF),
              child: Center(
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text('🐻', style: TextStyle(fontSize: 64)),
                  SizedBox(height: 8),
                  Text("Bozi'nin Macerası yükleniyor...", style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Colors.white)),
                ]),
              ),
            ),
          ),
        Positioned(
          left: 10,
          top: 10,
          child: SafeArea(
            child: GestureDetector(
              onTap: () {
                Sfx.play('click');
                Navigator.pop(context);
              },
              child: Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: Colors.white.withAlpha(225), shape: BoxShape.circle, boxShadow: const [
                  BoxShadow(color: Colors.black26, blurRadius: 4, offset: Offset(0, 2)),
                ]),
                child: const Icon(Icons.arrow_back_rounded, size: 30),
              ),
            ),
          ),
        ),
      ]),
    );
  }
}
