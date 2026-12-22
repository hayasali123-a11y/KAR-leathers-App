// Print preview: shows the receipt or label in the browser before printing.
import React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PrintPreview({ title, body }: { title: string; body: string }) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Preview</Button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="mx-auto mt-10 max-w-md rounded-lg bg-background p-4 shadow-lg" onClick={(event) => event.stopPropagation()}>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="whitespace-pre-wrap text-sm">{body}</pre>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

export default PrintPreview;
