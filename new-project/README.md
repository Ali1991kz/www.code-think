# CODE THINK: code-think-new copy

Open https://ali1991kz.github.io/www.code-think/new-project/ .
The original root application and its Firebase configuration are unchanged.
This entry point uses code-think-new, reuses the platform assets and gives the
copy separate Auth sessions, temporary-password vault keys, UI sessions and drafts.

Firebase Authentication Email/Password, Firestore Rules and the 7 indexes must
be configured in the new project. Teacher registration: new-project/register.html.
After the updated Firestore Rules are deployed to code-think-new, verified email
registration opens a private workspace without owner approval. Legacy setup is
still available at new-project/setup.html for existing teacher materials.

Existing pupils, passwords, learning records, grades and private teacher materials
have not been migrated. They require a separate authorized export/import.
This page explicitly labels that state. Do not treat the copy as a completed
student-data migration.
