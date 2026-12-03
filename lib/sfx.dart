import 'dart:async';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:file_picker/file_picker.dart';
import 'package:path_provider/path_provider.dart';

import 'state.dart';

/// Ses efektleri. Hata olursa oyun sessizce devam eder.
class Sfx {
  static final List<AudioPlayer> _pool = [];
  static int _next = 0;
  static AudioPlayer? _engine;
  static double _engineRate = 1;

  static Future<void> init() async {
    try {
      await AudioPlayer.global.setAudioContext(
        AudioContextConfig(focus: AudioContextConfigFocus.mixWithOthers).build(),
      );
    } catch (_) {}
    for (var i = 0; i < 5; i++) {
      final p = AudioPlayer();
      try {
        await p.setReleaseMode(ReleaseMode.stop);
      } catch (_) {}
      _pool.add(p);
    }
  }

  static Future<void> play(String name, {double volume = 1}) async {
    if (!game.sfxOn || _pool.isEmpty) return;
    final p = _pool[_next];
    _next = (_next + 1) % _pool.length;
    try {
      await p.stop();
      await p.play(AssetSource('sfx/$name.wav'), volume: volume);
    } catch (_) {}
  }

  static Future<void> horn(int i) => play('horn${i.clamp(0, 3)}');

  static Future<void> engineStart() async {
    if (!game.sfxOn) return;
    try {
      _engine ??= AudioPlayer();
      await _engine!.setReleaseMode(ReleaseMode.loop);
      _engineRate = 1;
      await _engine!.play(AssetSource('sfx/engine.wav'), volume: 0.32);
    } catch (_) {}
  }

  /// Motor sesinin perdesi (hız). Sadece belirgin değişimde uygulanır.
  static Future<void> engineRate(double r) async {
    if (_engine == null || (r - _engineRate).abs() < 0.08) return;
    _engineRate = r;
    try {
      await _engine!.setPlaybackRate(r);
    } catch (_) {}
  }

  /// Konuşma sırasında motor sesini kıs, konuşma anlaşılsın.
  static Future<void> duck(bool on) async {
    try {
      await _engine?.setVolume(on ? 0.08 : 0.32);
    } catch (_) {}
    FlyMusic.duck(on);
  }

  static Future<void> engineStop() async {
    try {
      await _engine?.stop();
    } catch (_) {}
  }
}

/// Hafif fon müziği. Ebeveyn panelinden kapatılabilir.
class Music {
  static AudioPlayer? _p;
  static bool _playing = false;
  static int _hold = 0;

  static Future<void> _sync() async {
    final want = game.musicOn && _hold == 0 && !game.showLock;
    if (want == _playing) return;
    _playing = want;
    try {
      if (want) {
        _p ??= AudioPlayer();
        await _p!.setReleaseMode(ReleaseMode.loop);
        await _p!.play(AssetSource('sfx/muzik.mp3'), volume: 0.16);
      } else {
        await _p?.pause();
      }
    } catch (_) {}
  }

  static void init() {
    game.addListener(_sync);
    _sync();
  }

  /// Yarış gibi kendi sesi olan ekranlarda müziği durdurur.
  static void hold() {
    _hold++;
    _sync();
  }

  static void release() {
    _hold = _hold > 0 ? _hold - 1 : 0;
    _sync();
  }
}

/// SoloTürk uçuş müziği. Ebeveyn telefondaki şarkıları seçer; dosyalar yalnızca
/// uygulamanın kendi klasörüne kopyalanır (uygulamanın içine gömülmez, paylaşılmaz).
/// Çocuk uçağa binince sırayla biri çalar, inince durur.
class FlyMusic {
  static AudioPlayer? _p;
  static StreamSubscription<void>? _done;
  static int _next = 0;
  static bool _on = false, _ducked = false;

  static Future<Directory> _dir() async {
    final d = Directory('${(await getApplicationDocumentsDirectory()).path}/ucus_muzik');
    if (!await d.exists()) await d.create(recursive: true);
    return d;
  }

  static Future<List<File>> list() async {
    try {
      final d = await _dir();
      final fs = d.listSync().whereType<File>().toList()..sort((a, b) => a.path.compareTo(b.path));
      return fs;
    } catch (_) {
      return [];
    }
  }

  /// Şarkı ekle: telefonun dosya seçicisi açılır. Eklenen şarkı sayısını döner.
  static Future<int> pick() async {
    final r = await FilePicker.platform.pickFiles(type: FileType.audio, allowMultiple: true);
    if (r == null) return 0;
    final d = await _dir();
    var n = 0;
    for (final f in r.files) {
      final p = f.path;
      if (p == null) continue;
      final name = f.name.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
      await File(p).copy('${d.path}/${DateTime.now().millisecondsSinceEpoch}_$name');
      n++;
    }
    return n;
  }

  static Future<void> clear() async {
    await stop();
    for (final f in await list()) {
      try {
        await f.delete();
      } catch (_) {}
    }
  }

  /// Uçağa binince ya da araca dönüşünce başlar; şarkı bitince sıradaki çalar.
  static Future<void> start() async {
    if (_on) return;
    final fs = await list();
    if (fs.isEmpty) return;
    _on = true;
    Music.hold();
    try {
      _p ??= AudioPlayer();
      _done ??= _p!.onPlayerComplete.listen((_) => _playNext());
      await _p!.setReleaseMode(ReleaseMode.stop);
      await _playNext();
    } catch (_) {}
  }

  static Future<void> _playNext() async {
    if (!_on) return;
    final fs = await list();
    if (fs.isEmpty) return;
    try {
      await _p!.play(DeviceFileSource(fs[_next++ % fs.length].path), volume: _ducked ? 0.22 : 0.7);
    } catch (_) {}
  }

  static Future<void> stop() async {
    if (!_on) return;
    _on = false;
    try {
      await _p?.stop();
    } catch (_) {}
    Music.release();
  }

  static Future<void> duck(bool on) async {
    _ducked = on;
    if (!_on) return;
    try {
      await _p?.setVolume(on ? 0.22 : 0.7);
    } catch (_) {}
  }
}
