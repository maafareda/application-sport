import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/services.dart';
import 'package:anis_gym_supply/main.dart';

void main() {
  test('Money is entered in dirhams and sent as integer cents', () {
    expect(cents('1 150,25'), 115025);
    expect(dh(115025), '1 150,25 DH');
    expect(() => cents('-1'), throwsFormatException);
  });

  testWidgets('Navigation vers les produits depuis le tableau de bord', (tester) async {
    await tester.pumpWidget(const GymSupplyApp(loadSavedPreferences: false));
    await tester.pumpAndSettle();
    expect(find.text('Bonjour Anis'), findsOneWidget);
    await tester.tap(find.byTooltip('Produits'));
    await tester.pumpAndSettle();
    expect(find.text('Produits'), findsWidgets);
  });

  testWidgets('La vente est accessible au raccourci F2', (tester) async {
    await tester.pumpWidget(const GymSupplyApp(loadSavedPreferences: false));
    await tester.pumpAndSettle();
    await tester.sendKeyDownEvent(LogicalKeyboardKey.f2);
    await tester.pump();
    await tester.sendKeyUpEvent(LogicalKeyboardKey.f2);
    await tester.pumpAndSettle();
    expect(find.text('Nouvelle vente'), findsOneWidget);
  });
}
