let rulesHintLogged = false;

export function warnFirestoreRulesNotDeployed(): void {
  if (!__DEV__ || rulesHintLogged) return;
  rulesHintLogged = true;
  console.warn(
    '[wristshelf] Firestore permission denied — security rules are not deployed for this project. ' +
      'Run: npx -y firebase-tools@latest login && npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes',
  );
}
