import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Upload, CheckCircle, AlertTriangle, Download } from "lucide-react";
import { toast } from "sonner";
import { siteDetailsAPI, type CameraConfig, type SiteDetails } from "@/integrations/firebase/siteDetailsAPI";
import { Alert, AlertDescription } from "@/components/ui/alert";

type SiteData = Partial<SiteDetails>;

const TEMPLATE_HEADERS = [
  'Supervisor Name',
  'Technician Name',
  'Date',
  'Mill Name',
  'Mill Location',
  'Unit No',
  'POC Name',
  'POC Contact',
  'GPU User Name',
  'GPU Password',
  'Digital Eye Machine Email',
  'Digital Eye Machine Password',
  'Digital Eye Line Email',
  'Digital Eye Line Password',
  'AnyDesk ID 1',
  'AnyDesk Password 1',
  'AnyDesk ID 2',
  'AnyDesk Password 2',
  'Tail Scale IP',
  'Remote AnyDesk Password',
  'Remote AnyDesk Account Name',
  'RustDesk ID 1',
  'RustDesk Password 1',
  'RustDesk ID 2',
  'RustDesk Password 2',
  'PC IP',
  'Subnet',
  'Default Gateway',
  'Live IP',
  'NVR IP-1',
  'NVR IP-2',
  'NVR Username',
  'NVR Password',
  'Camera Username',
  'Camera Password',
  'Camera 1',
  'Additional Details',
  'Hardware Completed',
  'Data Copy',
  'Patch 1 Date',
  'Patch 2 Date',
  'Completion Certificate',
  'ROI Created',
];

const toBoolean = (value?: string) => ['yes', 'true', 'y', '1'].includes((value ?? '').toLowerCase());

const downloadSampleTemplate = () => {
  const workbook = XLSX.utils.book_new();

  const sampleRows: Record<string, string>[] = [
    { 'Mill Name': 'ABC Textile Mill', 'Mill Location': 'Mumbai, Maharashtra', 'POC Name': 'Rajesh Kumar', 'POC Contact': '9876543210', 'GPU Password': 'Sonicgpu786', 'AnyDesk ID 1': 'AD123456', 'AnyDesk Password 1': 'Sonicgpu786', 'AnyDesk ID 2': 'AD789012', 'AnyDesk Password 2': 'Sonicgpu786', 'Supervisor Name': 'Mr. Singh', 'Technician Name': 'Amit Kumar' },
    { 'Mill Name': 'XYZ Cotton Mill', 'Mill Location': 'Ahmedabad, Gujarat', 'POC Name': 'Priya Sharma', 'POC Contact': '9123456789', 'GPU Password': 'Sonicgpu786', 'AnyDesk ID 1': 'AD345678', 'AnyDesk Password 1': 'Sonicgpu786', 'Supervisor Name': 'Ms. Patel', 'Technician Name': 'Raj Singh' },
    { 'Mill Name': 'DEF Spinning Unit', 'Mill Location': 'Coimbatore, Tamil Nadu', 'POC Name': 'Arun Singh', 'POC Contact': '9234567890', 'GPU Password': 'Sonicgpu786', 'AnyDesk ID 1': 'AD901234', 'AnyDesk Password 1': 'Sonicgpu786', 'Supervisor Name': 'Mr. Murugan', 'Technician Name': 'Ravi Kumar' },
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
    ...sampleRows.map((row) => TEMPLATE_HEADERS.map((header) => row[header] ?? '')),
  ]);

  worksheet['!cols'] = TEMPLATE_HEADERS.map((header) => ({ wch: Math.max(14, header.length + 2) }));

  worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };

  XLSX.utils.book_append_sheet(workbook, worksheet, 'Sites');

  const filename = `Sample_Sites_Template_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, filename);

  toast.success('Sample template downloaded successfully!');
};

interface BulkImportSitesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technicalProjectId?: string;
}

export function BulkImportSites({ open, onOpenChange, technicalProjectId }: BulkImportSitesProps) {
  const queryClient = useQueryClient();
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<SiteData[]>([]);
  const [step, setStep] = useState<"upload" | "preview" | "complete">("upload");
  const [successCount, setSuccessCount] = useState(0);
  const [failureCount, setFailureCount] = useState(0);

  const createBulkMutation = useMutation({
    mutationFn: async (data: SiteData[]) => {
      const results = { success: 0, failed: 0 };
      const errors: string[] = [];

      for (let i = 0; i < data.length; i++) {
        const row = data[i];

        if (!row.millName?.trim()) {
          errors.push(`Row ${i + 2}: Mill Name is required`);
          results.failed++;
          continue;
        }

        try {
          const siteData: SiteDetails = {
            ...row,
            millName: row.millName || "",
            date: row.date || new Date().toISOString().split("T")[0],
            gpuPassword: row.gpuPassword || "Sonicgpu786",
            anydeskPassword: row.anydeskPassword || "Sonicgpu786",
            anydeskPassword2: row.anydeskPassword2 || "Sonicgpu786",
            remoteanydeskPassword: row.remoteanydeskPassword || "Sonicgpu786",
            rustdeskPassword: row.rustdeskPassword || "Sonicgpu786",
            rustdeskPassword2: row.rustdeskPassword2 || "Sonicgpu786",
            nvrUsername: row.nvrUsername || "admin",
            nvrPassword: row.nvrPassword || "Sonicnvr786",
            cameraUsername: row.cameraUsername || "admin",
            cameraPassword: row.cameraPassword || "Sonicnvr786",
            cameras: row.cameras ?? [],
            hardwareCompleted: row.hardwareCompleted ?? false,
            dataCopy: row.dataCopy ?? false,
            completionCertificate: row.completionCertificate ?? false,
            roiCreated: row.roiCreated ?? false,
            technical_project_id: technicalProjectId || undefined,
          };

          console.log(`Importing row ${i + 2}: ${row.millName}`, siteData);
          await siteDetailsAPI.create(siteData);
          results.success++;
        } catch (error: any) {
          results.failed++;
          console.error(`Failed to import row ${i + 2}:`, error);
          errors.push(`Row ${i + 2} (${row.millName}): ${error.message || error}`);
        }
      }

      queryClient.invalidateQueries({ queryKey: ["sites"] });
      if (technicalProjectId) {
        queryClient.invalidateQueries({ queryKey: ["site-details"] });
      }

      return { results, errors };
    },
    onSuccess: (data) => {
      setSuccessCount(data.results.success);
      setFailureCount(data.results.failed);

      if (data.results.success > 0) {
        toast.success(`${data.results.success} site(s) imported successfully`);
      }

      if (data.errors.length > 0) {
        data.errors.forEach((error) => {
          toast.error(error);
        });
      }

      setStep("complete");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to import sites");
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = [
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];

    if (!validTypes.includes(file.type)) {
      toast.error("Please upload a valid Excel file (.xlsx or .xls)");
      return;
    }

    setExcelFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const firstSheet = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheet];

        const jsonData = XLSX.utils.sheet_to_json(sheet) as any[];

        if (jsonData.length === 0) {
          toast.error("Excel file is empty");
          return;
        }

        const findKey = (keys: string[]) => {
          return (row: any) => {
            const found = Object.keys(row).find((key) =>
              keys.some((k) => k.toLowerCase() === key.toLowerCase())
            );
            return found ? row[found] : undefined;
          };
        };

        const toString = (value: any) => {
          if (value === null || value === undefined || value === "") return undefined;
          return String(value).trim();
        };

        const mappedData: SiteData[] = jsonData.map((row) => {
          const get = (...names: string[]) => toString(findKey(names)(row));
          const cameras: CameraConfig[] = Object.keys(row)
            .flatMap((key) => {
              const match = /^camera\s*(\d+)$/i.exec(key.trim());
              const ip = toString(row[key]);
              return match && ip ? [{ id: match[1], name: `Camera ${match[1]}`, ip }] : [];
            })
            .sort((a, b) => Number(a.id) - Number(b.id));

          return {
            supervisorName: get("Supervisor Name", "supervisor"),
            technicianName: get("Technician Name", "technician"),
            date: get("Date"),
            millName: get("Mill Name", "mill"),
            millLocation: get("Mill Location", "location"),
            unitNo: get("Unit No"),
            pocName: get("POC Name", "poc"),
            pocContact: get("POC Contact", "contact", "phone"),
            gpuUserName: get("GPU User Name"),
            gpuPassword: get("GPU Password"),
            digitalEyeMachineEmail: get("Digital Eye Machine Email"),
            digitalEyeMachinePassword: get("Digital Eye Machine Password"),
            digitalEyeLineEmail: get("Digital Eye Line Email"),
            digitalEyeLinePassword: get("Digital Eye Line Password"),
            anydeskId: get("AnyDesk ID 1", "anydesk id", "anydesk 1"),
            anydeskPassword: get("AnyDesk Password 1", "anydesk password"),
            anydeskId2: get("AnyDesk ID 2", "anydesk 2"),
            anydeskPassword2: get("AnyDesk Password 2"),
            tailscaleIp: get("Tail Scale IP", "Tail-Scale IP"),
            remoteanydeskPassword: get("Remote AnyDesk Password"),
            remoteanydeskAccountName: get("Remote AnyDesk Account Name"),
            rustdeskId: get("RustDesk ID 1"),
            rustdeskPassword: get("RustDesk Password 1"),
            rustdeskId2: get("RustDesk ID 2"),
            rustdeskPassword2: get("RustDesk Password 2"),
            pcNic: get("PC IP", "PC NIC"),
            subnet: get("Subnet"),
            defaultGateway: get("Default Gateway"),
            liveIp: get("Live IP"),
            nvrIp: get("NVR IP-1"),
            nvrIp2: get("NVR IP-2"),
            nvrUsername: get("NVR Username"),
            nvrPassword: get("NVR Password"),
            cameraUsername: get("Camera Username"),
            cameraPassword: get("Camera Password"),
            cameras,
            additionalDetails: get("Additional Details"),
            hardwareCompleted: toBoolean(get("Hardware Completed")),
            dataCopy: toBoolean(get("Data Copy")),
            patch1Date: get("Patch 1 Date"),
            patch2Date: get("Patch 2 Date"),
            completionCertificate: toBoolean(get("Completion Certificate")),
            roiCreated: toBoolean(get("ROI Created")),
          };
        });

        setParsedData(mappedData);
        setStep("preview");
      } catch (error: any) {
        toast.error("Failed to parse Excel file: " + error.message);
      }
    };

    reader.onerror = () => {
      toast.error("Failed to read file");
    };

    reader.readAsBinaryString(file);
  };

  const handleImport = () => {
    if (parsedData.length === 0) {
      toast.error("No data to import");
      return;
    }

    createBulkMutation.mutate(parsedData);
  };

  const handleClose = () => {
    setExcelFile(null);
    setParsedData([]);
    setStep("upload");
    setSuccessCount(0);
    setFailureCount(0);
    onOpenChange(false);
  };

  const validRows = parsedData.filter((row) => row.millName);
  const invalidRows = parsedData.length - validRows.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Sites</DialogTitle>
          <DialogDescription>
            Import multiple sites from an Excel file
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {step === "upload" && (
            <>
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <strong>Mill Name</strong> is required. All other columns are optional. Use the sample template for the full list of supported columns, including Camera 1 IP and Yes/No checklist values.
                </AlertDescription>
              </Alert>

              <div className="flex items-center justify-center gap-2 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <Download className="h-4 w-4 text-blue-600" />
                <span className="text-sm text-blue-700">Need help with the format?</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={downloadSampleTemplate}
                  className="text-blue-600 hover:text-blue-700 underline p-0 h-auto font-semibold"
                >
                  Download Sample Template
                </Button>
              </div>

              <div
                onClick={() => document.getElementById("excel-upload-sites")?.click()}
                className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-12 text-center cursor-pointer hover:border-muted-foreground/50 hover:bg-muted/50 transition"
              >
                <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                <p className="text-sm font-medium text-foreground mb-1">
                  Click to upload Excel file
                </p>
                <p className="text-xs text-muted-foreground">
                  .xlsx or .xls files only
                </p>
              </div>

              <input
                id="excel-upload-sites"
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                className="hidden"
              />

              {excelFile && (
                <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <span className="text-sm text-green-700">{excelFile.name}</span>
                </div>
              )}
            </>
          )}

          {step === "preview" && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Preview Data ({validRows.length} valid rows)</h3>
                  {invalidRows > 0 && (
                    <Badge variant="destructive">{invalidRows} invalid</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Review the data before importing. Rows with missing Mill Name will be skipped.
                </p>
              </div>

              {invalidRows > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    {invalidRows} row(s) are missing Mill Name and will be skipped
                  </AlertDescription>
                </Alert>
              )}

              <Card className="max-h-96 overflow-x-auto">
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted border-b sticky top-0">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium">Mill Name</th>
                        <th className="px-4 py-2 text-left font-medium">Location</th>
                        <th className="px-4 py-2 text-left font-medium">POC Name</th>
                        <th className="px-4 py-2 text-left font-medium">POC Contact</th>
                        <th className="px-4 py-2 text-left font-medium">GPU Password</th>
                        <th className="px-4 py-2 text-left font-medium">AnyDesk ID 1</th>
                        <th className="px-4 py-2 text-left font-medium">Supervisor</th>
                        <th className="px-4 py-2 text-left font-medium">Technician</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedData.map((row, idx) => {
                        const isValid = row.millName;
                        return (
                          <tr
                            key={idx}
                            className={`border-b ${
                              !isValid ? "bg-red-50" : idx % 2 === 0 ? "bg-muted/30" : ""
                            }`}
                          >
                            <td className="px-4 py-2">{row.millName || "—"}</td>
                            <td className="px-4 py-2">{row.millLocation || "—"}</td>
                            <td className="px-4 py-2">{row.pocName || "—"}</td>
                            <td className="px-4 py-2">{row.pocContact || "—"}</td>
                            <td className="px-4 py-2">{row.gpuPassword || "—"}</td>
                            <td className="px-4 py-2">{row.anydeskId || "—"}</td>
                            <td className="px-4 py-2">{row.supervisorName || "—"}</td>
                            <td className="px-4 py-2">{row.technicianName || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          )}

          {step === "complete" && (
            <div className="space-y-4">
              <Alert className="bg-green-50 border-green-200">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-700">
                  Import completed
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-2 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <p className="text-muted-foreground text-sm mb-2">Successfully Imported</p>
                      <p className="text-3xl font-bold text-green-600">{successCount}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <p className="text-muted-foreground text-sm mb-2">Failed</p>
                      <p className={`text-3xl font-bold ${failureCount > 0 ? "text-red-600" : "text-muted-foreground"}`}>
                        {failureCount}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          {step === "upload" && (
            <>
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (excelFile) {
                    document.getElementById("excel-upload-sites")?.click();
                  }
                }}
                disabled={!excelFile}
              >
                Choose Another File
              </Button>
            </>
          )}

          {step === "preview" && (
            <>
              <Button variant="outline" onClick={() => setStep("upload")}>
                Back
              </Button>
              <Button
                onClick={handleImport}
                disabled={validRows.length === 0 || createBulkMutation.isPending}
              >
                {createBulkMutation.isPending ? "Importing..." : `Import ${validRows.length} Sites`}
              </Button>
            </>
          )}

          {step === "complete" && (
            <Button onClick={handleClose}>Close</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
