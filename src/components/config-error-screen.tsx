import React from 'react';
import { AlertTriangle } from 'lucide-react';

export function ConfigErrorScreen({ title, message }: { title: string; message: string }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-paper">
      <div className="max-w-md text-center space-y-3" role="alert">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl">{title}</h1>
        <p className="text-sm text-muted-foreground break-words">{message}</p>
      </div>
    </main>
  );
}
