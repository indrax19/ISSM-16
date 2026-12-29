import * as XLSX from 'xlsx';
import { SiteDetails } from '@/integrations/firebase/siteDetailsAPI';
import { ProjectTracking } from '@/integrations/firebase/projectTrackingAPI';

interface SiteColumn {
  header: string;
  width: number;
  value: (site: SiteDetails) => string;
}

type TextSiteField = {
  [K in keyof SiteDetails]-?: SiteDetails[K] extends string | undefined ? K : never;
}[keyof SiteDetails];

type ChecklistSiteField = 'hardwareCompleted' | 'dataCopy' | 'completionCertificate' | 'roiCreated';

const textColumn = (header: string, width: number, field: TextSiteField): SiteColumn => ({
  header,
  width,
  value: (site) => site[field] || '',
});

const checklistColumn = (header: string, width: number, field: ChecklistSiteField): SiteColumn => ({
  header,
  width,
  value: (site) => (site[field] ? 'Yes' : 'No'),
});

function getSiteColumns(cameraCount: number): SiteColumn[] {
  const cameraColumns: SiteColumn[] = Array.from({ length: cameraCount }, (_, index) => ({
    header: `Camera ${index + 1}`,
    width: 16,
    value: (site) => site.cameras?.[index]?.ip || '',
  }));

  return [
    textColumn('Date', 14, 'date'),
    textColumn('Supervisor Name', 18, 'supervisorName'),
    textColumn('Technician Name', 18, 'technicianName'),
    textColumn('Mill Name', 20, 'millName'),
    textColumn('Mill Location', 18, 'millLocation'),
    textColumn('Unit No', 12, 'unitNo'),
    textColumn('POC Name', 18, 'pocName'),
    textColumn('POC Contact', 18, 'pocContact'),
    textColumn('GPU User Name', 18, 'gpuUserName'),
    textColumn('GPU Password', 18, 'gpuPassword'),
    textColumn('Digital Eye Machine Email', 26, 'digitalEyeMachineEmail'),
    textColumn('Digital Eye Machine Password', 26, 'digitalEyeMachinePassword'),
    textColumn('Digital Eye Line Email', 26, 'digitalEyeLineEmail'),
    textColumn('Digital Eye Line Password', 26, 'digitalEyeLinePassword'),
    textColumn('AnyDesk ID 1', 16, 'anydeskId'),
    textColumn('AnyDesk Password 1', 18, 'anydeskPassword'),
    textColumn('AnyDesk ID 2', 16, 'anydeskId2'),
    textColumn('AnyDesk Password 2', 18, 'anydeskPassword2'),
    textColumn('Tail Scale IP', 16, 'tailscaleIp'),
    textColumn('Remote AnyDesk Password', 22, 'remoteanydeskPassword'),
    textColumn('Remote AnyDesk Account Name', 24, 'remoteanydeskAccountName'),
    textColumn('RustDesk ID 1', 16, 'rustdeskId'),
    textColumn('RustDesk Password 1', 18, 'rustdeskPassword'),
    textColumn('RustDesk ID 2', 16, 'rustdeskId2'),
    textColumn('RustDesk Password 2', 18, 'rustdeskPassword2'),
    textColumn('PC IP', 16, 'pcNic'),
    textColumn('Subnet', 16, 'subnet'),
    textColumn('Default Gateway', 18, 'defaultGateway'),
    textColumn('Live IP', 16, 'liveIp'),
    textColumn('NVR IP-1', 16, 'nvrIp'),
    textColumn('NVR IP-2', 16, 'nvrIp2'),
    textColumn('NVR Username', 14, 'nvrUsername'),
    textColumn('NVR Password', 16, 'nvrPassword'),
    textColumn('Camera Username', 18, 'cameraUsername'),
    textColumn('Camera Password', 18, 'cameraPassword'),
    ...cameraColumns,
    textColumn('Additional Details', 35, 'additionalDetails'),
    checklistColumn('Hardware Completed', 18, 'hardwareCompleted'),
    checklistColumn('Data Copy', 14, 'dataCopy'),
    textColumn('Patch 1 Date', 14, 'patch1Date'),
    textColumn('Patch 2 Date', 14, 'patch2Date'),
    checklistColumn('Completion Certificate', 22, 'completionCertificate'),
    checklistColumn('ROI Created', 14, 'roiCreated'),
  ];
}

function writeSitesWorkbook(sites: SiteDetails[], sheetName: string, filename: string) {
  const cameraCount = Math.max(1, ...sites.map((site) => site.cameras?.length ?? 0));
  const columns = getSiteColumns(cameraCount);

  const worksheet = XLSX.utils.aoa_to_sheet([
    columns.map((column) => column.header),
    ...sites.map((site) => columns.map((column) => column.value(site))),
  ]);

  worksheet['!cols'] = columns.map((column) => ({ wch: column.width }));
  worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
}

export function exportSiteToExcel(site: SiteDetails) {
  writeSitesWorkbook([site], 'Sites', `${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function exportSiteDataToExcel(sites: SiteDetails[]) {
  writeSitesWorkbook(sites, 'Sites', `Technical_Sites_${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function exportAllSitesToExcel(sites: SiteDetails[]) {
  writeSitesWorkbook(sites, 'Sites', `All_Sites_${new Date().toISOString().split('T')[0]}.xlsx`);
}

function getProjectRow(project: ProjectTracking): (string | number)[] {
  return [
    project.millName || '',
    project.city || '',
    project.district || '',
    project.address || '',
    project.state || '',
    project.unitNo || '',
    project.pocName || '',
    project.pocPhone || '',
    project.projectStatus || '',
    project.supplierName || '',
    project.logisticsStatus || '',
    project.poStatus || '',
    project.poDate || '',
    project.startDate || '',
    project.endDate || '',
    project.projectDurationDays || 0,
    project.supervisorName || '',
    project.technicianNames?.join(', ') || '',
    project.teamStatus || '',
    project.hardwareDeliveryStatus || '',
    project.remarks || '',
    project.created_at ? new Date(project.created_at).toLocaleDateString() : '',
    project.updated_at ? new Date(project.updated_at).toLocaleDateString() : '',
  ];
}

export function exportProjectTrackingToExcel(projects: ProjectTracking[]) {
  const workbook = XLSX.utils.book_new();

  // Create header row with improved field names
  const headers = [
    'Mill Name',
    'City',
    'District',
    'Address',
    'State',
    'Unit No',
    'Point of Contact Name',
    'Point of Contact Phone',
    'Project Status',
    'Supplier Name',
    'Logistics Status',
    'Purchase Order Status',
    'Purchase Order Date',
    'Start Date',
    'End Date',
    'Duration (days)',
    'Supervisor Name',
    'Technician Names',
    'Team Status',
    'Hardware Delivery Status',
    'Remarks',
    'Created Date',
    'Updated Date',
  ];

  const data = [headers];

  // Add each project as a row
  projects.forEach((project) => {
    data.push(getProjectRow(project).map(String));
  });

  const worksheet = XLSX.utils.aoa_to_sheet(data);

  // Professional styling with blue header
  const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFF' }, size: 12 },
    fill: { fgColor: { rgb: '1F4788' } }, // Professional blue
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: {
      left: { style: 'thin' },
      right: { style: 'thin' },
      top: { style: 'thin' },
      bottom: { style: 'thin' },
    },
  };

  // Apply header styling
  headers.forEach((_, colIndex) => {
    const cellAddress = XLSX.utils.encode_col(colIndex) + '1';
    worksheet[cellAddress].s = headerStyle;
  });

  // Apply borders and alignment to all data cells
  const rowCount = data.length;
  const colCount = headers.length;
  for (let r = 1; r < rowCount; r++) {
    for (let c = 0; c < colCount; c++) {
      const cellAddress = XLSX.utils.encode_col(c) + (r + 1);
      if (worksheet[cellAddress]) {
        worksheet[cellAddress].s = {
          border: {
            left: { style: 'thin', color: { rgb: 'D3D3D3' } },
            right: { style: 'thin', color: { rgb: 'D3D3D3' } },
            top: { style: 'thin', color: { rgb: 'D3D3D3' } },
            bottom: { style: 'thin', color: { rgb: 'D3D3D3' } },
          },
          alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
        };
      }
    }
  }

  // Set column widths for better readability
  worksheet['!cols'] = [
    { wch: 20 }, // Mill Name
    { wch: 15 }, // City
    { wch: 15 }, // District
    { wch: 25 }, // Address
    { wch: 15 }, // State
    { wch: 12 }, // Unit No
    { wch: 22 }, // Point of Contact Name
    { wch: 22 }, // Point of Contact Phone
    { wch: 18 }, // Project Status
    { wch: 18 }, // Supplier Name
    { wch: 18 }, // Logistics Status
    { wch: 20 }, // Purchase Order Status
    { wch: 20 }, // Purchase Order Date
    { wch: 12 }, // Start Date
    { wch: 12 }, // End Date
    { wch: 14 }, // Duration (days)
    { wch: 18 }, // Supervisor Name
    { wch: 30 }, // Technician Names
    { wch: 18 }, // Team Status
    { wch: 22 }, // Hardware Delivery Status
    { wch: 35 }, // Remarks
    { wch: 12 }, // Created Date
    { wch: 12 }, // Updated Date
  ];

  // Set row height for header
  worksheet['!rows'] = [{ hpx: 25 }];

  // Freeze header row
  worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };

  XLSX.utils.book_append_sheet(workbook, worksheet, 'Projects');

  // Generate filename with date
  const filename = `Project_Tracking_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, filename);
}
