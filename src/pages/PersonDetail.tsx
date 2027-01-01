import { useState, useRef, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { personsAPI, personItemsAPI, personItemTransactionsAPI, personSitesAPI } from "@/integrations/firebase/firestore";
import { realtimePersonsAPI, realtimePersonItemsAPI, realtimePersonItemTransactionsAPI, realtimePersonSitesAPI } from "@/integrations/firebase/realtimeAPI";
import { technicalProjectsAPI, type TechnicalProject } from "@/integrations/firebase/technicalProjectsAPI";
import { useAuth } from "@/context/AuthContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { ArrowLeft, Plus, Package, Pencil, Trash2, Send, MessageSquarePlus, Undo2, Clock, Download } from "lucide-react";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { z } from "zod";

const addItemSchema = z.object({
  item_name: z.string().trim().min(1, "Item name required").max(100),
  serial_no: z.string().trim().max(100).optional(),
  quantity: z.number().min(1, "Quantity must be at least 1").max(1000, "Quantity must be 1000 or less"),
  notes: z.string().trim().max(500).optional(),
});

const issueItemSchema = z.object({
  quantity_issued: z.number().min(1, "Quantity must be at least 1"),
  recipient_name: z.string().trim().min(1, "Recipient name required").max(100),
  notes: z.string().trim().max(500).optional(),
});

const PERSON_SITE_STATUSES = ["Scheduled", "Travelling", "Onsite – Work In Progress", "On Hold / Access Issue", "Issue / Escalated", "Onsite – Completed", "Returned to Base", "Completed", "Cancelled / Aborted", "Standby / Idle"] as const;
const PERSON_SITE_STATUS_ROW_CLASSES: Record<(typeof PERSON_SITE_STATUSES)[number], string> = {
  Scheduled: "bg-blue-50 hover:bg-blue-100",
  Completed: "bg-green-50 hover:bg-green-100",
  Travelling: "bg-amber-50 hover:bg-amber-100",
  "Onsite – Work In Progress": "bg-yellow-50 hover:bg-yellow-100",
  "Onsite – Completed": "bg-emerald-50 hover:bg-emerald-100",
  "Returned to Base": "bg-slate-100 hover:bg-slate-200",
  "Standby / Idle": "bg-gray-100 hover:bg-gray-200",
  "On Hold / Access Issue": "bg-orange-50 hover:bg-orange-100",
  "Issue / Escalated": "bg-red-50 hover:bg-red-100",
  "Cancelled / Aborted": "bg-stone-200 hover:bg-stone-300",
};

const addSiteSchema = z.object({
  site_name: z.string().trim().min(1, "Site name required").max(100),
  status: z.enum(PERSON_SITE_STATUSES, {
    errorMap: () => ({ message: "Status required" }),
  }),
  helper_name: z.string().trim().max(100).optional(),
  poc_name: z.string().trim().max(100).optional(),
  poc_designation: z.string().trim().max(100).optional(),
  poc_contact: z.string().trim().max(20).optional(),
  location: z.string().trim().max(100).optional(),
  sector: z.string().trim().min(1, "Sector required").max(100),
  scheduled_date: z.string().optional(),
});


export default function PersonDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAdmin, appUser } = useAuth();

  // Realtime subscription refs
  const personUnsubRef = useRef<(() => void) | null>(null);
  const itemsUnsubRef = useRef<(() => void) | null>(null);
  const issuedItemsUnsubRef = useRef<(() => void) | null>(null);
  const sitesUnsubRef = useRef<(() => void) | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [issueItemId, setIssueItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState<number | string>("");
  const [notes, setNotes] = useState("");
  const [serialNos, setSerialNos] = useState<string[]>([]);
  const addQuantityValue = parseInt(quantity as string);
  const serialCount = Number.isFinite(addQuantityValue) && addQuantityValue > 0 ? Math.min(addQuantityValue, 1000) : 0;
  const serialFields = Array.from({ length: serialCount }, (_, i) => serialNos[i] ?? "");
  const [issueQuantity, setIssueQuantity] = useState<number | string>("");
  const [issueSerialNos, setIssueSerialNos] = useState<string[]>([]);
  const [editSerialNos, setEditSerialNos] = useState<string[]>([]);
  const editQuantityValue = parseInt(quantity as string);
  const editSerialCount = Number.isFinite(editQuantityValue) && editQuantityValue > 0 ? Math.min(editQuantityValue, 1000) : 0;
  const editSerialFields = Array.from({ length: editSerialCount }, (_, i) => editSerialNos[i] ?? "");
  const issueQuantityValue = parseInt(issueQuantity as string);
  const issueSerialCount = Number.isFinite(issueQuantityValue) && issueQuantityValue > 0 ? Math.min(issueQuantityValue, 1000) : 0;
  const issueSerialFields = Array.from({ length: issueSerialCount }, (_, i) => issueSerialNos[i] ?? "");
  const [recipientName, setRecipientName] = useState("");
  const [issueNotes, setIssueNotes] = useState("");
  const [filter, setFilter] = useState("");
  const [addSiteOpen, setAddSiteOpen] = useState(false);
  const [editSiteOpen, setEditSiteOpen] = useState(false);
  const [editSiteId, setEditSiteId] = useState<string | null>(null);
  const [siteName, setSiteName] = useState("");
  const [siteStatus, setSiteStatus] = useState<(typeof PERSON_SITE_STATUSES)[number] | "">("");
  const [remarksSite, setRemarksSite] = useState<any>(null);
  const [statusHistorySite, setStatusHistorySite] = useState<any>(null);
  const [siteRemarkText, setSiteRemarkText] = useState("");
  const [helperName, setHelperName] = useState("");
  const [pocDesignation, setPocDesignation] = useState("");
  const [pocName, setPocName] = useState("");
  const [pocContact, setPocContact] = useState("");
  const [location, setLocation] = useState("");
  const [sector, setSector] = useState("");
  const [technicalProjects, setTechnicalProjects] = useState<TechnicalProject[]>([]);
  const [scheduledDate, setScheduledDate] = useState("");
  const [person, setPerson] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [issuedItems, setIssuedItems] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [siteFilter, setSiteFilter] = useState("");
  const [siteSectorFilter, setSiteSectorFilter] = useState("all");
  const filteredSites = sites.filter((site) =>
    (site.site_name || "").toLowerCase().includes(siteFilter.trim().toLowerCase()) &&
    (siteSectorFilter === "all" || site.sector === siteSectorFilter)
  );
  const [sitePageSize, setSitePageSize] = useState<"25" | "50" | "all">("25");
  const [sitePage, setSitePage] = useState(1);
  const sitePageCount = sitePageSize === "all" ? 1 : Math.max(1, Math.ceil(filteredSites.length / Number(sitePageSize)));
  const currentSitePage = Math.min(sitePage, sitePageCount);
  const sitePageStart = sitePageSize === "all" ? 0 : (currentSitePage - 1) * Number(sitePageSize);
  const pagedSites = sitePageSize === "all" ? filteredSites : filteredSites.slice(sitePageStart, sitePageStart + Number(sitePageSize));

  // Realtime subscriptions
  useEffect(() => technicalProjectsAPI.subscribeAll(setTechnicalProjects), []);

  useEffect(() => {
    if (!id) return;

    setIsLoading(true);

    // Subscribe to person
    personUnsubRef.current = realtimePersonsAPI.subscribeById(id, (data) => {
      setPerson(data);
    });

    // Subscribe to person items
    itemsUnsubRef.current = realtimePersonItemsAPI.subscribeByPerson(id, (data) => {
      setItems(data);
      setIsLoading(false);
    });

    // Subscribe to issued items (transactions)
    issuedItemsUnsubRef.current = realtimePersonItemTransactionsAPI.subscribeByPerson(id, (data) => {
      setIssuedItems(data);
    });

    // Subscribe to person sites
    sitesUnsubRef.current = realtimePersonSitesAPI.subscribeByPerson(id, (data) => {
      setSites(data);
    });

    // Cleanup subscriptions on unmount or id change
    return () => {
      personUnsubRef.current?.();
      itemsUnsubRef.current?.();
      issuedItemsUnsubRef.current?.();
      sitesUnsubRef.current?.();
    };
  }, [id]);

  const addMutation = useMutation({
    mutationFn: async () => {
      const serialValue = serialFields.map((s) => s.trim()).filter(Boolean).join(", ");
      const parsed = addItemSchema.parse({
        item_name: itemName,
        serial_no: serialValue || undefined,
        quantity: parseInt(quantity as string),
        notes: notes || undefined,
      });
      await personItemsAPI.create({
        person_id: id!,
        item_name: parsed.item_name,
        ...(parsed.serial_no ? { serial_no: parsed.serial_no } : {}),
        quantity: parsed.quantity,
        ...(parsed.notes ? { notes: parsed.notes } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-items", id] });
      toast.success("Item added");
      setAddOpen(false);
      setItemName("");
      setSerialNos([]);
      setQuantity("");
      setNotes("");
    },
    onError: (err: any) => {
      if (err.issues) toast.error(err.issues[0].message);
      else toast.error("Failed to add item");
    },
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      const parsed = addItemSchema.parse({
        item_name: itemName,
        quantity: parseInt(quantity as string),
        notes: notes || undefined,
      });
      const existingItem = items.find((item) => item.id === editItemId);
      if (!existingItem) throw new Error("Item not found");
      if (!isAdmin && parsed.quantity < existingItem.quantity) {
        throw new Error("You can only increase an item's quantity");
      }
      const serialValue = editSerialFields.map((s) => s.trim()).filter(Boolean).join(", ");
      await personItemsAPI.update(editItemId!, {
        item_name: parsed.item_name,
        quantity: parsed.quantity,
        serial_no: serialValue,
        ...(parsed.notes ? { notes: parsed.notes } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-items", id] });
      toast.success("Item updated");
      setEditOpen(false);
      setEditItemId(null);
      setItemName("");
      setQuantity("");
      setNotes("");
      setEditSerialNos([]);
    },
    onError: (err: any) => {
      if (err.message === "You can only increase an item's quantity") {
        if (!isAdmin) toast.warning("You can’t decrease this item’s quantity. Contact an administrator if the quantity needs correction.");
      } else if (err.issues) toast.error(err.issues[0].message);
      else toast.error("Failed to update item");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!isAdmin) throw new Error("Only administrators can delete items");
      await personItemsAPI.delete(itemId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-items", id] });
      toast.success("Item deleted");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete item"),
  });

  const revertItemMutation = useMutation({
    mutationFn: (transactionId: string) => {
      if (!isAdmin) throw new Error("Only administrators can revert issued items");
      return personItemTransactionsAPI.revert(transactionId, appUser?.fullName || appUser?.email);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-items", id] });
      queryClient.invalidateQueries({ queryKey: ["person-issued-items", id] });
      toast.success("Issued item returned to inventory");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to return item"),
  });

  const addSiteMutation = useMutation({
    mutationFn: async () => {
      const parsed = addSiteSchema.parse({
        site_name: siteName,
        status: siteStatus,
        helper_name: helperName || undefined,
        poc_name: pocName || undefined,
        poc_designation: pocDesignation || undefined,
        poc_contact: pocContact || undefined,
        location: location || undefined,
        sector,
        scheduled_date: siteStatus === "Scheduled" ? scheduledDate || undefined : undefined,
      });
      await personSitesAPI.create({
        person_id: id!,
        site_name: parsed.site_name,
        status: parsed.status,
        ...(parsed.helper_name ? { helper_name: parsed.helper_name } : {}),
        ...(parsed.poc_name ? { poc_name: parsed.poc_name } : {}),
        ...(parsed.poc_designation ? { poc_designation: parsed.poc_designation } : {}),
        ...(parsed.poc_contact ? { poc_contact: parsed.poc_contact } : {}),
        ...(parsed.location ? { location: parsed.location } : {}),
        ...(parsed.sector ? { sector: parsed.sector } : {}),
        ...(parsed.scheduled_date ? { scheduled_date: parsed.scheduled_date } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-sites", id] });
      toast.success("Site added");
      setAddSiteOpen(false);
      setSiteName("");
      setSector("");
      setSiteStatus("");
      setHelperName("");
      setPocName("");
      setPocDesignation("");
      setPocContact("");
      setLocation("");
      setScheduledDate("");
    },
    onError: (err: any) => {
      if (err.issues) toast.error(err.issues[0].message);
      else toast.error("Failed to add site");
    },
  });

  const editSiteMutation = useMutation({
    mutationFn: async () => {
      const parsed = addSiteSchema.parse({
        site_name: siteName,
        status: siteStatus,
        helper_name: helperName || undefined,
        poc_name: pocName || undefined,
        poc_designation: pocDesignation || undefined,
        poc_contact: pocContact || undefined,
        location: location || undefined,
        sector,
        scheduled_date: siteStatus === "Scheduled" ? scheduledDate || undefined : undefined,
      });
      const currentSite = sites.find((site) => site.id === editSiteId);
      await personSitesAPI.update(editSiteId!, {
        site_name: parsed.site_name,
        status: parsed.status,
        helper_name: parsed.helper_name || "",
        poc_designation: parsed.poc_designation || "",
        ...(parsed.poc_name ? { poc_name: parsed.poc_name } : {}),
        ...(parsed.poc_contact ? { poc_contact: parsed.poc_contact } : {}),
        ...(parsed.location ? { location: parsed.location } : {}),
        sector: parsed.sector,
        scheduled_date: siteStatus === "Scheduled" ? parsed.scheduled_date || "" : "",
        completed_date: siteStatus === "Completed"
          ? currentSite?.status === "Completed" ? currentSite?.completed_date || "" : format(new Date(), "yyyy-MM-dd")
          : "",
        ...(currentSite && currentSite.status !== parsed.status ? {
          status_history: [
            ...(currentSite?.status_history || []),
            {
              id: crypto.randomUUID(),
              fromStatus: currentSite?.status || "",
              toStatus: parsed.status,
              changedAt: new Date().toISOString(),
              changedBy: appUser?.fullName || appUser?.email || "Unknown User",
            },
          ],
        } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-sites", id] });
      toast.success("Site updated");
      setEditSiteOpen(false);
      setEditSiteId(null);
      setSiteName("");
      setSiteStatus("");
      setHelperName("");
      setPocName("");
      setPocDesignation("");
      setPocContact("");
      setLocation("");
      setScheduledDate("");
    },
    onError: (err: any) => {
      if (err.issues) toast.error(err.issues[0].message);
      else toast.error("Failed to update site");
    },
  });

  const deleteSiteMutation = useMutation({
    mutationFn: async (siteId: string) => {
      await personSitesAPI.delete(siteId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-sites", id] });
      toast.success("Site deleted");
    },
    onError: () => toast.error("Failed to delete site"),
  });

  const updateSiteStatusMutation = useMutation({
    mutationFn: async ({ siteId, status }: { siteId: string; status: (typeof PERSON_SITE_STATUSES)[number] }) => {
      const currentSite = sites.find((site) => site.id === siteId);
      const historyEntry = {
        id: crypto.randomUUID(),
        fromStatus: currentSite?.status || "",
        toStatus: status,
        changedAt: new Date().toISOString(),
        changedBy: appUser?.fullName || appUser?.email || "Unknown User",
      };
      await personSitesAPI.update(siteId, {
        status,
        status_history: [...(currentSite?.status_history || []), historyEntry],
        ...(status === "Scheduled" ? {} : { scheduled_date: "" }),
        completed_date: status === "Completed" ? format(new Date(), "yyyy-MM-dd") : "",
      });
    },
    onSuccess: () => toast.success("Site status updated"),
    onError: () => toast.error("Failed to update site status"),
  });

  const updateSiteScheduleMutation = useMutation({
    mutationFn: ({ siteId, scheduled_date }: { siteId: string; scheduled_date: string }) =>
      personSitesAPI.update(siteId, { scheduled_date }),
    onError: () => toast.error("Failed to update schedule date"),
  });

  const updateSiteCompletedDateMutation = useMutation({
    mutationFn: ({ siteId, completed_date }: { siteId: string; completed_date: string }) =>
      personSitesAPI.update(siteId, { completed_date }),
    onError: () => toast.error("Failed to update completed date"),
  });

  const addSiteRemarkMutation = useMutation({
    mutationFn: async () => {
      if (!remarksSite?.id || !siteRemarkText.trim()) throw new Error("Enter a remark first");
      const remark = {
        id: crypto.randomUUID(),
        text: siteRemarkText.trim(),
        createdAt: new Date().toISOString(),
        createdBy: appUser?.fullName || appUser?.email,
      };
      await personSitesAPI.update(remarksSite.id, { remarks: [...(remarksSite.remarks || []), remark] });
    },
    onSuccess: () => {
      toast.success("Remark saved to history");
      setSiteRemarkText("");
      setRemarksSite(null);
    },
    onError: (error: Error) => toast.error(error.message || "Failed to save remark"),
  });

  const issueMutation = useMutation({
    mutationFn: async () => {
      const parsed = issueItemSchema.parse({
        quantity_issued: parseInt(issueQuantity as string),
        recipient_name: recipientName,
        notes: issueNotes || undefined,
      });

      const item = items?.find((i) => i.id === issueItemId);
      if (!item) throw new Error("Item not found");

      // Validate that issued quantity does not exceed available quantity
      if (parsed.quantity_issued > item.quantity) {
        throw new Error(`Cannot issue more than available quantity (${item.quantity})`);
      }

      // Update item quantity by deducting the issued amount
      const newQuantity = item.quantity - parsed.quantity_issued;
      const existingSerials = (item.serial_no || "").split(",").map((s) => s.trim()).filter(Boolean);
      const matchedSerials = issueSerialFields
        .map((s) => s.trim())
        .filter((s) => s && existingSerials.includes(s));
      const remainingSerials = existingSerials.filter((s) => !matchedSerials.includes(s));
      const serialValue = matchedSerials.join(", ");
      await personItemsAPI.update(issueItemId!, {
        quantity: newQuantity,
        ...(matchedSerials.length > 0 ? { serial_no: remainingSerials.join(", ") } : {}),
      });

      // Create transaction log
      await personItemTransactionsAPI.create({
        person_item_id: issueItemId!,
        person_id: id!,
        item_name: item.item_name,
        quantity_issued: parsed.quantity_issued,
        recipient_name: parsed.recipient_name,
        ...(serialValue ? { serial_no: serialValue } : {}),
        created_by: appUser?.fullName || appUser?.email || "Unknown User",
        ...(parsed.notes ? { notes: parsed.notes } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["person-items", id] });
      queryClient.invalidateQueries({ queryKey: ["person-issued-items", id] });
      toast.success("Item issued successfully");
      setIssueOpen(false);
      setIssueItemId(null);
      setIssueQuantity("");
      setIssueSerialNos([]);
      setRecipientName("");
      setIssueNotes("");
    },
    onError: (err: any) => {
      if (err.issues) toast.error(err.issues[0].message);
      else toast.error(err.message || "Failed to issue item");
    },
  });

  const filtered = items?.filter(
    (i) =>
      i.quantity > 0 && (
        i.item_name.toLowerCase().includes(filter.toLowerCase()) ||
        (i.notes && i.notes.toLowerCase().includes(filter.toLowerCase()))
      )
  );
  const editedItem = items.find((item) => item.id === editItemId);
  const isQuantityDecrease = !isAdmin && !!editedItem && quantity !== "" && Number(quantity) < editedItem.quantity;

  const openEdit = (item: any) => {
    setEditItemId(item.id);
    setItemName(item.item_name);
    setQuantity(item.quantity);
    setNotes(item.notes || "");
    setEditSerialNos((item.serial_no || "").split(",").map((s: string) => s.trim()).filter(Boolean));
    setEditOpen(true);
  };

  const openIssue = (item: any) => {
    setIssueItemId(item.id);
    setIssueQuantity("");
    setIssueSerialNos([]);
    setRecipientName("");
    setIssueNotes("");
    setIssueOpen(true);
  };

  const exportToExcel = (sheetName: string, fileName: string, headers: string[], rows: (string | number)[][]) => {
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    XLSX.writeFile(workbook, `${fileName}-${format(new Date(), "yyyy-MM-dd")}.xlsx`);
  };

  const exportInventoryExcel = () => {
    exportToExcel(
      "Inventory Items",
      `${person?.name || "person"}-inventory-items`,
      ["Item Name", "Quantity", "Serial No.", "Notes", "Added"],
      filtered.map((item) => [item.item_name, item.quantity, item.serial_no || "", item.notes || "", format(new Date(item.created_at), "yyyy-MM-dd")]),
    );
  };

  const exportIssuedExcel = () => {
    exportToExcel(
      "Issued Items",
      `${person?.name || "person"}-issued-items`,
      ["Item Name", "Quantity Issued", "Serial No.", "Recipient Name", "Description", "Issued On", "Status"],
      issuedItems.map((transaction: any) => [
        transaction.item_name,
        transaction.quantity_issued,
        transaction.serial_no || "",
        transaction.recipient_name || "",
        transaction.notes || "",
        format(new Date(transaction.created_at), "yyyy-MM-dd h:mm a"),
        transaction.reverted_at ? "Returned to inventory" : "Issued",
      ]),
    );
  };

  const exportSitesExcel = () => {
    exportToExcel(
      "Assign Sites",
      `${person?.name || "person"}-assigned-sites`,
      ["Sr.", "Site Name", "Location", "Sector", "Helper Name", "POC Name", "POC Designation", "POC Contact", "Status", "Scheduled Date", "Completed Date", "Remarks"],
      filteredSites.map((site, index) => [
        filteredSites.length - index,
        site.site_name || "",
        site.location || "",
        site.sector || "",
        site.helper_name || "",
        site.poc_name || "",
        site.poc_designation || "",
        site.poc_contact || "",
        site.status || "",
        site.scheduled_date || "",
        site.completed_date || "",
        site.remarks?.length || 0,
      ]),
    );
  };

  const openEditSite = (site: any) => {
    setEditSiteId(site.id);
    setSiteName(site.site_name);
    setSiteStatus(site.status);
    setHelperName(site.helper_name || "");
    setPocName(site.poc_name || "");
    setPocDesignation(site.poc_designation || "");
    setPocContact(site.poc_contact || "");
    setLocation(site.location || "");
    setSector(site.sector || "");
    setScheduledDate(site.scheduled_date || "");
    setEditSiteOpen(true);
  };

  const handleDeleteItem = (itemId: string) => {
    if (!isAdmin) {
      toast.error("Permission Denied: Only administrators can delete items");
      return;
    }

    if (!window.confirm("Are you sure you want to delete this item?")) {
      return;
    }

    deleteMutation.mutate(itemId);
  };

  const handleDeleteSite = (siteId: string) => {
    if (!window.confirm("Are you sure you want to delete this assigned site?")) {
      return;
    }

    deleteSiteMutation.mutate(siteId);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/personal-inventory")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold text-foreground">{person?.name ?? "Person"}</h1>
          <p className="text-muted-foreground text-sm">Manage inventory items</p>
        </div>
      </div>

      <Tabs defaultValue="sites" className="space-y-4">
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="sites">Assign Sites</TabsTrigger>
          <TabsTrigger value="inventory">Inventory Items</TabsTrigger>
          <TabsTrigger value="issued">Issued Items</TabsTrigger>
        </TabsList>

        <TabsContent value="inventory" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Filter by name or notes..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full sm:max-w-sm"
            />
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" onClick={exportInventoryExcel} disabled={filtered.length === 0} className="w-full gap-2 sm:w-auto">
                <Download className="h-4 w-4" /> Excel
              </Button>
              <Button onClick={() => setAddOpen(true)} className="w-full gap-2 sm:w-auto">
                <Plus className="h-4 w-4" /> Add Item
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground">Loading...</div>
              ) : filtered && filtered.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[3in] whitespace-normal">Item Name</TableHead>
                      <TableHead className="w-[1.5in] whitespace-normal">Quantity</TableHead>
                      <TableHead className="w-[4in] whitespace-normal">Serial No.</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Added</TableHead>
                      <TableHead className="w-28 text-right"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-normal break-words font-medium">{item.item_name}</TableCell>
                        <TableCell className="whitespace-normal">{item.quantity}</TableCell>
                        <TableCell className="whitespace-normal break-words text-sm text-muted-foreground">{item.serial_no || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{item.notes || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {format(new Date(item.created_at), "MMM d, yyyy")}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          <div className="ml-auto flex w-max items-center justify-end gap-1 whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:text-blue-700"
                              onClick={() => openIssue(item)}
                              aria-label="Issue item"
                              title="Issue item"
                            >
                              <Send className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                              onClick={() => openEdit(item)}
                              aria-label="Edit item"
                              title="Edit item"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {isAdmin && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => handleDeleteItem(item.id)}
                                aria-label="Delete item"
                                title="Delete item"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="flex flex-col items-center py-12">
                  <Package className="h-10 w-10 text-muted-foreground/40 mb-3" />
                  <p className="text-muted-foreground text-sm">No items for this person</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="issued" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" onClick={exportIssuedExcel} disabled={issuedItems.length === 0} className="w-full gap-2 sm:w-auto">
              <Download className="h-4 w-4" /> Excel
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              {issuedItems && issuedItems.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item Name</TableHead>
                      <TableHead>Quantity Issued</TableHead>
                      <TableHead>Serial No.</TableHead>
                      <TableHead>Recipient Name</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Issued On</TableHead>
                      <TableHead className="w-[1in] min-w-[1in] max-w-[1in] px-1">Status</TableHead>
                      {isAdmin && <TableHead className="w-12 text-right"><span className="sr-only">Actions</span></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {issuedItems.map((transaction: any) => (
                      <TableRow key={transaction.id}>
                        <TableCell className="font-medium">{transaction.item_name}</TableCell>
                        <TableCell>{transaction.quantity_issued}</TableCell>
                        <TableCell className="whitespace-normal break-words text-sm text-muted-foreground">{transaction.serial_no || "—"}</TableCell>
                        <TableCell>{transaction.recipient_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{transaction.notes || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {format(new Date(transaction.created_at), "MMM d, yyyy h:mm a")}
                        </TableCell>
                        <TableCell>{transaction.reverted_at ? "Returned to inventory" : "Issued"}</TableCell>
                        {isAdmin && (
                          <TableCell className="text-right">
                            {!transaction.reverted_at && (
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  if (window.confirm(`Return ${transaction.quantity_issued} ${transaction.item_name} to inventory?`)) {
                                    revertItemMutation.mutate(transaction.id);
                                  }
                                }}
                                disabled={revertItemMutation.isPending}
                                aria-label="Revert item to inventory"
                                title="Revert item to inventory"
                              >
                                <Undo2 className="h-4 w-4" />
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="flex flex-col items-center py-12">
                  <Package className="h-10 w-10 text-muted-foreground/40 mb-3" />
                  <p className="text-muted-foreground text-sm">No items issued yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sites" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Search by site name..."
              value={siteFilter}
              onChange={(e) => { setSiteFilter(e.target.value); setSitePage(1); }}
              className="w-full sm:max-w-sm"
            />
            <Select value={siteSectorFilter} onValueChange={(value) => { setSiteSectorFilter(value); setSitePage(1); }}>
              <SelectTrigger className="w-full sm:w-56" aria-label="Filter by sector">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                <SelectItem value="all">All sectors</SelectItem>
                {technicalProjects.map((project) => (
                  <SelectItem key={project.id} value={project.name}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" onClick={exportSitesExcel} disabled={filteredSites.length === 0} className="w-full gap-2 sm:w-auto">
                <Download className="h-4 w-4" /> Excel
              </Button>
              <Button onClick={() => setAddSiteOpen(true)} className="w-full gap-2 sm:w-auto">
                <Plus className="h-4 w-4" /> Add Site
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {sites && sites.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">Sr.</TableHead>
                      <TableHead>Site Name</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Sector</TableHead>
                      <TableHead>Helper Name</TableHead>
                      <TableHead className="w-[2in] min-w-[2in] max-w-[2in]">POC Name / Contact</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="w-[1.6in] min-w-[1.6in] max-w-[1.6in] text-center">Scheduled Date</TableHead>
                      <TableHead className="w-[1.6in] min-w-[1.6in] max-w-[1.6in] text-center">Completed Date</TableHead>
                      <TableHead className="text-center">Remarks</TableHead>
                      <TableHead className="w-20 text-right"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSites.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={11} className="py-8 text-center text-sm text-muted-foreground">
                          No sites match "{siteFilter}"
                        </TableCell>
                      </TableRow>
                    )}
                    {pagedSites.map((site, index) => (
                      <TableRow key={site.id} className={`${PERSON_SITE_STATUS_ROW_CLASSES[site.status as (typeof PERSON_SITE_STATUSES)[number]] || "bg-background hover:bg-muted/50"} transition-colors`}>
                        <TableCell className="text-muted-foreground">{filteredSites.length - (sitePageStart + index)}</TableCell>
                        <TableCell className="font-medium">{site.site_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{site.location || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{site.sector || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{site.helper_name || "—"}</TableCell>
                        <TableCell className="w-[2in] min-w-[2in] max-w-[2in] whitespace-normal break-words">
                          <div className="font-medium">{site.poc_name || "—"}</div>
                          {site.poc_designation && <div className="text-sm text-muted-foreground">{site.poc_designation}</div>}
                          <div className="text-sm text-muted-foreground">{site.poc_contact || "—"}</div>
                        </TableCell>
                        <TableCell className="w-[1in] min-w-[1in] max-w-[1in] px-1 text-center">
                          <select
                            aria-label={`Status for ${site.site_name}`}
                            title={site.status}
                            value={site.status}
                            onChange={(event) => updateSiteStatusMutation.mutate({ siteId: site.id, status: event.target.value as (typeof PERSON_SITE_STATUSES)[number] })}
                            disabled={updateSiteStatusMutation.isPending}
                            className="h-9 w-full min-w-0 max-w-full rounded-md border border-input bg-background px-1 text-center text-xs"
                          >
                            {PERSON_SITE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                        </TableCell>
                        <TableCell className="w-[1.6in] min-w-[1.6in] max-w-[1.6in] px-1 text-center">
                          {site.status === "Scheduled" ? (
                            <Input
                              type="date"
                              aria-label={`Schedule date for ${site.site_name}`}
                              value={site.scheduled_date || ""}
                              onChange={(event) => updateSiteScheduleMutation.mutate({ siteId: site.id, scheduled_date: event.target.value })}
                              className="h-9 w-full min-w-0 px-2 text-center text-xs"
                            />
                          ) : "—"}
                        </TableCell>
                        <TableCell className="w-[1.6in] min-w-[1.6in] max-w-[1.6in] px-1 text-center">
                          {site.status === "Completed" ? (
                            <Input
                              type="date"
                              aria-label={`Completed date for ${site.site_name}`}
                              value={site.completed_date || ""}
                              onChange={(event) => updateSiteCompletedDateMutation.mutate({ siteId: site.id, completed_date: event.target.value })}
                              className="h-9 w-full min-w-0 px-2 text-center text-xs"
                            />
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button variant="outline" size="sm" className="gap-1" onClick={() => { setRemarksSite(site); setSiteRemarkText(""); }}>
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            {site.remarks?.length || 0}
                          </Button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          <div className="ml-auto flex w-max items-center justify-end gap-1 whitespace-nowrap">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-600 hover:bg-white/70 hover:text-slate-900"
                              onClick={() => setStatusHistorySite(site)}
                              aria-label="View status history"
                              title="View status history"
                            >
                              <Clock className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                              onClick={() => openEditSite(site)}
                              aria-label="Edit site"
                              title="Edit site"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => handleDeleteSite(site.id!)}
                              aria-label="Delete site"
                              title="Delete site"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="flex flex-col items-center py-12">
                  <Package className="h-10 w-10 text-muted-foreground/40 mb-3" />
                  <p className="text-muted-foreground text-sm">No sites assigned yet</p>
                </div>
              )}
            </CardContent>
          </Card>
          {filteredSites.length > 0 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Rows per page</span>
                <Select
                  value={sitePageSize}
                  onValueChange={(value) => { setSitePageSize(value as "25" | "50" | "all"); setSitePage(1); }}
                >
                  <SelectTrigger className="h-9 w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="all">All</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <span className="text-sm text-muted-foreground">
                  Page {currentSitePage} of {sitePageCount} ({filteredSites.length} sites)
                </span>
                <Button variant="outline" size="sm" onClick={() => setSitePage(currentSitePage - 1)} disabled={currentSitePage <= 1}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSitePage(currentSitePage + 1)} disabled={currentSitePage >= sitePageCount}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Add Item Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl lg:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Item to {person?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-start">
              <div className="space-y-2">
                <Label htmlFor="add-item-name">Item Name *</Label>
                <Input
                  id="add-item-name"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Camera, NVR"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-item-quantity">Quantity *</Label>
                <Input
                  id="add-item-quantity"
                  type="number"
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 4"
                  min="1"
                  max="1000"
                />
              </div>
              <div className="space-y-2">
                <Label>Serial No.</Label>
                {serialFields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Enter a quantity to add serial boxes.</p>
                ) : (
                  serialFields.map((value, index) => (
                    <Input
                      key={index}
                      aria-label={`Serial number ${index + 1}`}
                      value={value}
                      onChange={(e) => {
                        const next = [...serialFields];
                        next[index] = e.target.value;
                        setSerialNos(next);
                      }}
                      placeholder={`Serial ${index + 1}`}
                      maxLength={100}
                    />
                  ))
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-item-notes">Notes</Label>
              <Textarea
                id="add-item-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes (optional)"
                maxLength={500}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" onClick={() => addMutation.mutate()} disabled={addMutation.isPending}>
              {addMutation.isPending ? "Adding..." : "Add Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl lg:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Item</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-start">
              <div className="space-y-2">
                <Label htmlFor="edit-item-name">Item Name *</Label>
                <Input
                  id="edit-item-name"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Camera, NVR"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-item-quantity">Quantity *</Label>
                <Input
                  id="edit-item-quantity"
                  type="number"
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 4"
                  min="1"
                  max="1000"
                  aria-invalid={isQuantityDecrease}
                  aria-describedby={isQuantityDecrease ? "quantity-decrease-warning" : undefined}
                />
              </div>
              <div className="space-y-2">
                <Label>Serial No.</Label>
                {editSerialFields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Enter a quantity to add serial boxes.</p>
                ) : (
                  editSerialFields.map((value, index) => (
                    <Input
                      key={index}
                      aria-label={`Serial number ${index + 1}`}
                      value={value}
                      onChange={(e) => {
                        const next = [...editSerialFields];
                        next[index] = e.target.value;
                        setEditSerialNos(next);
                      }}
                      placeholder={`Serial ${index + 1}`}
                      maxLength={100}
                    />
                  ))
                )}
              </div>
            </div>
            {isQuantityDecrease && <p id="quantity-decrease-warning" role="alert" className="text-sm font-medium text-amber-700">You can’t decrease this item’s quantity. Contact an administrator if the quantity needs correction.</p>}
            <div className="space-y-2">
              <Label htmlFor="edit-item-notes">Notes</Label>
              <Textarea
                id="edit-item-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes (optional)"
                maxLength={500}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" onClick={() => editMutation.mutate()} disabled={editMutation.isPending || isQuantityDecrease}>
              {editMutation.isPending ? "Updating..." : "Update Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Issue Item Dialog */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl lg:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Issue Item</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
            <div className="space-y-2">
              <Label>Quantity to Issue *</Label>
              <Input
                type="number"
                value={issueQuantity}
                onChange={(e) => setIssueQuantity(e.target.value)}
                placeholder="e.g. 2"
                min="1"
              />
            </div>
            <div className="space-y-2">
              <Label>Serial No.</Label>
              {issueSerialFields.length === 0 ? (
                <p className="text-sm text-muted-foreground">Enter a quantity to add serial boxes.</p>
              ) : (
                issueSerialFields.map((value, index) => (
                  <Input
                    key={index}
                    aria-label={`Serial number ${index + 1}`}
                    value={value}
                    onChange={(e) => {
                      const next = [...issueSerialFields];
                      next[index] = e.target.value;
                      setIssueSerialNos(next);
                    }}
                    placeholder={`Serial ${index + 1}`}
                    maxLength={100}
                  />
                ))
              )}
            </div>
            </div>
            <div className="space-y-2">
              <Label>Recipient Name / Mill Name *</Label>
              <Input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. John Smith, Ahmed Khan"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Input
                value={issueNotes}
                onChange={(e) => setIssueNotes(e.target.value)}
                placeholder="Additional notes (optional)"
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIssueOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => issueMutation.mutate()} disabled={issueMutation.isPending}>
              {issueMutation.isPending ? "Issuing..." : "Issue Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Site Dialog */}
      <Dialog open={addSiteOpen} onOpenChange={setAddSiteOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl lg:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Add Site to {person?.name}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:items-start">
            <div className="space-y-2">
              <Label htmlFor="add-site-sector">Sector *</Label>
              <Select value={sector} onValueChange={setSector}>
                <SelectTrigger id="add-site-sector" className="w-full">
                  <SelectValue placeholder="Select sector..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {technicalProjects.map((project) => (
                    <SelectItem key={project.id} value={project.name}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-name">Site Name *</Label>
              <Input
                id="add-site-name"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder="e.g. New York Office, London Branch"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-location">Location</Label>
              <Input
                id="add-site-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. 123 Main St, New York, NY"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-helper-name">Helper Name</Label>
              <Input
                id="add-site-helper-name"
                value={helperName}
                onChange={(e) => setHelperName(e.target.value)}
                placeholder="e.g. Ali Khan"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-poc-name">POC Name</Label>
              <Input
                id="add-site-poc-name"
                value={pocName}
                onChange={(e) => setPocName(e.target.value)}
                placeholder="e.g. John Smith"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-poc-contact">POC Contact Number</Label>
              <Input
                id="add-site-poc-contact"
                value={pocContact}
                onChange={(e) => setPocContact(e.target.value)}
                placeholder="e.g. +1-555-0123"
                maxLength={20}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-poc-designation">Designation</Label>
              <Input
                id="add-site-poc-designation"
                value={pocDesignation}
                onChange={(e) => setPocDesignation(e.target.value)}
                placeholder="e.g. Manager, Engineer"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-site-status">Status *</Label>
              <Select value={siteStatus} onValueChange={(value) => setSiteStatus(value as (typeof PERSON_SITE_STATUSES)[number])}>
                <SelectTrigger id="add-site-status" className="w-full">
                  <SelectValue placeholder="Select status..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {PERSON_SITE_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {siteStatus === "Scheduled" && (
              <div className="space-y-2">
                <Label htmlFor="add-site-scheduled-date">Scheduled Date</Label>
                <Input
                  id="add-site-scheduled-date"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setAddSiteOpen(false)}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" onClick={() => addSiteMutation.mutate()} disabled={addSiteMutation.isPending}>
              {addSiteMutation.isPending ? "Adding..." : "Add Site"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={remarksSite !== null} onOpenChange={(open) => !open && setRemarksSite(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Site remarks</DialogTitle>
          </DialogHeader>
          <div className="max-h-64 space-y-3 overflow-y-auto">
            {remarksSite?.remarks?.length ? [...remarksSite.remarks].reverse().map((remark: any) => (
              <div key={remark.id} className="rounded-lg border p-3">
                <p className="whitespace-pre-wrap">{remark.text}</p>
                <p className="mt-2 text-xs text-muted-foreground">{new Date(remark.createdAt).toLocaleString()}{remark.createdBy ? ` · ${remark.createdBy}` : ""}</p>
              </div>
            )) : <p className="py-6 text-center text-sm text-muted-foreground">No remarks yet.</p>}
          </div>
          <div>
            <Label htmlFor="site-remark">Add remark</Label>
            <Textarea id="site-remark" value={siteRemarkText} onChange={(event) => setSiteRemarkText(event.target.value)} placeholder="Document follow-up actions or important notes..." className="mt-2" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemarksSite(null)}>Close</Button>
            <Button onClick={() => addSiteRemarkMutation.mutate()} disabled={addSiteRemarkMutation.isPending || !siteRemarkText.trim()}>
              {addSiteRemarkMutation.isPending ? "Saving..." : "Save remark"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={statusHistorySite !== null} onOpenChange={(open) => !open && setStatusHistorySite(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Status history · {statusHistorySite?.site_name}</DialogTitle>
          </DialogHeader>
          {statusHistorySite?.status_history?.length ? (
            <div className="space-y-3">
              {[...statusHistorySite.status_history].reverse().map((entry: any) => (
                <div key={entry.id} className="rounded-lg border p-3">
                  <p className="font-medium">{entry.fromStatus || "Created"} → {entry.toStatus}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{format(new Date(entry.changedAt), "MMM d, yyyy h:mm a")}</p>
                  {entry.changedBy && <p className="mt-1 text-xs text-muted-foreground">{entry.changedBy}</p>}
                </div>
              ))}
            </div>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">No status changes recorded yet.</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusHistorySite(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editSiteOpen} onOpenChange={setEditSiteOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl lg:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Edit Site</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:items-start">
            <div className="space-y-2">
              <Label htmlFor="edit-site-sector">Sector *</Label>
              <Select value={sector} onValueChange={setSector}>
                <SelectTrigger id="edit-site-sector" className="w-full">
                  <SelectValue placeholder="Select sector..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {technicalProjects.map((project) => (
                    <SelectItem key={project.id} value={project.name}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-name">Site Name *</Label>
              <Input
                id="edit-site-name"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder="e.g. New York Office, London Branch"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-location">Location</Label>
              <Input
                id="edit-site-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. 123 Main St, New York, NY"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-helper-name">Helper Name</Label>
              <Input
                id="edit-site-helper-name"
                value={helperName}
                onChange={(e) => setHelperName(e.target.value)}
                placeholder="e.g. Ali Khan"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-poc-name">POC Name</Label>
              <Input
                id="edit-site-poc-name"
                value={pocName}
                onChange={(e) => setPocName(e.target.value)}
                placeholder="e.g. John Smith"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-poc-contact">POC Contact Number</Label>
              <Input
                id="edit-site-poc-contact"
                value={pocContact}
                onChange={(e) => setPocContact(e.target.value)}
                placeholder="e.g. +1-555-0123"
                maxLength={20}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-poc-designation">Designation</Label>
              <Input
                id="edit-site-poc-designation"
                value={pocDesignation}
                onChange={(e) => setPocDesignation(e.target.value)}
                placeholder="e.g. Manager, Engineer"
                maxLength={100}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-site-status">Status *</Label>
              <Select value={siteStatus} onValueChange={(value) => setSiteStatus(value as (typeof PERSON_SITE_STATUSES)[number])}>
                <SelectTrigger id="edit-site-status" className="w-full">
                  <SelectValue placeholder="Select status..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {PERSON_SITE_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {siteStatus === "Scheduled" && (
              <div className="space-y-2">
                <Label htmlFor="edit-site-scheduled-date">Scheduled Date</Label>
                <Input
                  id="edit-site-scheduled-date"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setEditSiteOpen(false)}>
              Cancel
            </Button>
            <Button className="w-full sm:w-auto" onClick={() => editSiteMutation.mutate()} disabled={editSiteMutation.isPending}>
              {editSiteMutation.isPending ? "Updating..." : "Update Site"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
