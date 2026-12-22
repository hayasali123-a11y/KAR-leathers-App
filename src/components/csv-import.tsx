// CsvImport: choose a file and hand its text to a caller for parsing.
import React from "react";

interface CsvImportProps {
  onText: (text: string) => void;
  accept?: string;
  label?: string;
}

export function CsvImport({ onText, accept = ".csv", label = "Import CSV" }: CsvImportProps): React.JSX.Element {
  return (
    <input
      type="file"
      accept={accept}
      aria-label={label}
      className="text-sm"
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        file.text().then((text) => onText(text));
      }}
    />
  );
}

export default CsvImport;
