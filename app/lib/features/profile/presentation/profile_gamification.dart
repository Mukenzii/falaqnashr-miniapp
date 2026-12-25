import 'package:flutter/foundation.dart';

import '../../gamification/data/gamification_repository.dart';
import '../../gamification/domain/gamification_models.dart';

/// Profil ekranlari uchun gamification ko'rinishi. Ma'lumot manbai —
/// [GamificationRepository] (hozircha mock, docs/v2/BACKEND_API.md §3.2).
@immutable
class ProfileGam {
  const ProfileGam(this.summary, this.config);

  factory ProfileGam.current() {
    final repo = GamificationRepository.instance;
    return ProfileGam(repo.summary.value, repo.config.value);
  }

  /// Ikkala notifier — `ListenableBuilder` uchun.
  static Listenable get listenable {
    final repo = GamificationRepository.instance;
    return Listenable.merge([repo.summary, repo.config]);
  }

  final GamSummary summary;
  final GamConfig config;

  /// Server darajasi (`GET /me/gamification` → `level.number`; hech qachon
  /// pasaymaydi). Summary hali yuklanmagan bo'lsa — yong'oqdan hisoblanadi.
  GamLevel get level {
    final n = summary.levelNumber;
    if (n != null) {
      for (final l in config.levels) {
        if (l.index == n) return l;
      }
    }
    return config.levelFor(summary.acorns);
  }

  GamLevel? get next => config.nextLevel(level);

  /// Dizayndagi kabi mutlaq nisbat: 1 240 / 1 500 → 83%.
  double get progress {
    final n = next;
    if (n == null || n.minAcorns <= 0) return 1;
    return (summary.acorns / n.minAcorns).clamp(0.0, 1.0);
  }

  int get toNext {
    final n = next;
    if (n == null) return 0;
    final left = n.minAcorns - summary.acorns;
    return left < 0 ? 0 : left;
  }
}
