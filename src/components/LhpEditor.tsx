"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  Images,
  Info,
  Loader2,
  MapPin,
  PenTool,
  Save,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
  type LiveGpsResult,
} from "@/lib/photo-client";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DownloadButton } from "@/components/DownloadButton";
import { useCurrentUser } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { SpkrtFormSection } from "@/components/SpkrtFormSection";
import { CustomFormSection } from "@/components/CustomFormSection";
import {
  buildSpkrtDestination,
  buildSpkrtLhpNarrative,
  buildSpkrtPerihal,
  createEmptySpkrtFormData,
  type Spkrt2027FormData,
} from "@/lib/spkrt-form";
import {
  renderCustomTemplate,
  type CustomFormSchema,
  type CustomFormValues,
} from "@/lib/custom-form";
import { formatIndonesianDateTime, getTodayWib } from "@/lib/utils";
import {
  formatPhotoStamp,
  isGpsAccurateForLabel,
  MAX_ACCURATE_GPS_METERS,
} from "@/lib/photo-stamp";

interface TeamOption {
  id: string;
  code: string;
  name: string;
  defaultPerihal: string;
  color: string;
  formType?: string;
  formSchema?: CustomFormSchema | null;
}

interface SavedPhoto {
  id: string;
  imageUrl: string;
  caption: string | null;
  source: "LIVE_CAMERA" | "UPLOAD";
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationLabel?: string | null;
  capturedAt: string | null;
  exifDevice: string | null;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
}

interface PendingPhoto extends ExtractedPhotoPayload {
  tempId: string;
  previewUrl: string;
  caption: string;
}

interface BankPhotoOption {
  id: string;
  imageUrl: string;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationLabel?: string | null;
  capturedAt: string;
  exifDevice: string | null;
  usedInLhpId: string | null;
}

interface InitialLhp {
  id: string;
  userId: string;
  userName?: string;
  teamId: string;
  teamFormType?: string;
  teamFormSchema?: CustomFormSchema | null;
  taskDate: string;
  destination: string;
  perihal: string;
  reportContent: string;
  formData?: Spkrt2027FormData | CustomFormValues | null;
  status: "DRAFT" | "FINAL";
  photos: SavedPhoto[];
}

function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|heic|heif|bmp)$/i.test(file.name);
}

export function LhpEditor({
  initialLhp,
  defaultDate,
  defaultTeamId,
  defaultDestination,
  initialBankPhotoIds,
  readOnly = false,
  showGpsInfo = true,
  justSaved,
}: {
  initialLhp?: InitialLhp;
  defaultDate?: string;
  defaultTeamId?: string;
  defaultDestination?: string;
  initialBankPhotoIds?: string[];
  readOnly?: boolean;
  showGpsInfo?: boolean;
  justSaved?: "DRAFT" | "FINAL";
}) {
  const router = useRouter();
  const toast = useToast();
  const currentUser = useCurrentUser();
  const isEditing = Boolean(initialLhp);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const exportSectionRef = useRef<HTMLDivElement | null>(null);
  const [highlightExport, setHighlightExport] = useState(
    justSaved === "FINAL"
  );

  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [hasSignature, setHasSignature] = useState<boolean>(
    currentUser ? Boolean(currentUser.signatureUrl) : true
  );
  const [teamId, setTeamId] = useState(
    initialLhp?.teamId || defaultTeamId || ""
  );
  const [taskDate, setTaskDate] = useState(
    initialLhp?.taskDate || defaultDate || getTodayWib()
  );
  const [destination, setDestination] = useState(
    initialLhp?.destination || defaultDestination || ""
  );
  const [autoMatchedWilayah, setAutoMatchedWilayah] = useState<{
    kecCode: string;
    kecName: string;
    desaCode: string;
    desaName: string;
    formattedDestination: string;
  } | null>(null);
  const appliedCustomWilayahRef = useRef(false);
  const [perihal, setPerihal] = useState(initialLhp?.perihal || "");
  const [reportContent, setReportContent] = useState(
    initialLhp?.reportContent || ""
  );
  const [spkrtForm, setSpkrtForm] = useState<Spkrt2027FormData>(
    initialLhp?.teamFormType === "SPKRT_2027" && initialLhp?.formData
      ? {
          ...createEmptySpkrtFormData(),
          ...(initialLhp.formData as Partial<Spkrt2027FormData>),
        }
      : createEmptySpkrtFormData()
  );
  const [customFormValues, setCustomFormValues] = useState<CustomFormValues>(
    initialLhp?.teamFormType === "CUSTOM_BUILDER" && initialLhp?.formData
      ? (initialLhp.formData as CustomFormValues)
      : {}
  );
  const [narrativeEditedManually, setNarrativeEditedManually] = useState(
    Boolean(initialLhp?.reportContent && initialLhp?.formData)
  );
  const [status, setStatus] = useState<"DRAFT" | "FINAL">(
    initialLhp?.status || "DRAFT"
  );
  const [savedPhotos, setSavedPhotos] = useState<SavedPhoto[]>(
    initialLhp?.photos || []
  );
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [bankPhotos, setBankPhotos] = useState<BankPhotoOption[]>([]);
  const [pendingBankPhotos, setPendingBankPhotos] = useState<BankPhotoOption[]>(
    []
  );
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [bankModalSelectedIds, setBankModalSelectedIds] = useState<string[]>(
    []
  );
  const [attachingBank, setAttachingBank] = useState(false);

  const [dateWarning, setDateWarning] = useState<{
    allowed: boolean;
    reason?: string;
    existingLhpId?: string;
    warnings?: Array<{
      id: string;
      title: string;
      reason: string | null;
      message: string;
    }>;
  } | null>(null);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState("");
  const [photoDiagnosticNotice, setPhotoDiagnosticNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: "danger" | "warning" | "primary";
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Auto-scroll ke panel Unduh Dokumen setelah baru saja membuat & memfinalisasi LHP
  useEffect(() => {
    if (justSaved === "FINAL" && exportSectionRef.current) {
      const t1 = setTimeout(() => {
        exportSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 220);
      const t2 = setTimeout(() => setHighlightExport(false), 4500);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [justSaved]);

  function scrollToExportPanel() {
    exportSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setHighlightExport(true);
    setTimeout(() => setHighlightExport(false), 2600);
  }

  // Load teams & Bank Foto Lapangan (data user sudah tersedia 0ms dari AppShell context!)
  useEffect(() => {
    if (currentUser) {
      setHasSignature(Boolean(currentUser.signatureUrl));
      setSpkrtForm((prev) => ({
        ...prev,
        pmlName: prev.pmlName || currentUser.name || "",
        pmlCode: prev.pmlCode || currentUser.nip || "",
      }));
    }

    Promise.all([
      fetch("/api/admin/teams").then((r) => r.json()),
      readOnly
        ? Promise.resolve({ photos: [] })
        : fetch("/api/field-photos").then((r) => (r.ok ? r.json() : { photos: [] })),
    ]).then(([teamsData, bankData]) => {
      const loadedBank: BankPhotoOption[] = bankData.photos || [];
      setBankPhotos(loadedBank);
      if (!initialLhp && initialBankPhotoIds && initialBankPhotoIds.length > 0) {
        const preselected = loadedBank.filter((b) =>
          initialBankPhotoIds.includes(b.id)
        );
        if (preselected.length > 0) {
          setPendingBankPhotos(preselected);
        }
      }

      const allActiveTeams: TeamOption[] = (teamsData.teams || []).filter(
        (t: TeamOption & { isActive?: boolean }) => t.isActive !== false
      );
      const userTeamIds = new Set(
        (currentUser?.teams || []).map((t) => t.teamId)
      );
      const preferredTeams =
        userTeamIds.size > 0
          ? allActiveTeams.filter((t) => userTeamIds.has(t.id))
          : allActiveTeams;

      setTeams(preferredTeams.length > 0 ? preferredTeams : allActiveTeams);

      if (!initialLhp) {
        const initialSelected =
          (defaultTeamId &&
            allActiveTeams.find((t) => t.id === defaultTeamId)) ||
          preferredTeams[0] ||
          allActiveTeams[0];
        if (initialSelected) {
          setTeamId(initialSelected.id);
          setPerihal((prev) => prev || initialSelected.defaultPerihal);
        }
      }
    });
  }, [currentUser, initialLhp, defaultTeamId, initialBankPhotoIds, readOnly]);

  // Live validasi tanggal terhadap aturan 1 hari = 1 LHP & penandaan Admin
  useEffect(() => {
    if (readOnly || !taskDate) return;
    const params = new URLSearchParams({ date: taskDate });
    if (teamId) params.set("teamId", teamId);
    if (initialLhp?.id) params.set("excludeLhpId", initialLhp.id);

    const timer = setTimeout(() => {
      fetch(`/api/calendar/check?${params.toString()}`)
        .then((r) => r.json())
        .then((res) => setDateWarning(res))
        .catch(() => {});
    }, 200);

    return () => clearTimeout(timer);
  }, [taskDate, teamId, initialLhp?.id, readOnly]);

  const selectedTeam = teams.find((t) => t.id === teamId);
  const activeFormType = selectedTeam?.formType || initialLhp?.teamFormType || "STANDARD";
  const isSpkrtForm = activeFormType === "SPKRT_2027";
  const activeCustomSchema: CustomFormSchema | null =
    activeFormType === "CUSTOM_BUILDER"
      ? selectedTeam?.formSchema || initialLhp?.teamFormSchema || null
      : null;
  const isCustomBuilderForm =
    activeFormType === "CUSTOM_BUILDER" &&
    Boolean(activeCustomSchema && activeCustomSchema.fields?.length > 0);
  const hasStructuredForm = isSpkrtForm || isCustomBuilderForm;

  // Auto-match catatan lokasi dari penanda kalender ke kode Kecamatan & Desa Garut
  useEffect(() => {
    if (initialLhp || !defaultDestination || defaultDestination.trim().length < 3) {
      return;
    }
    let active = true;
    fetch(`/api/wilayah/garut?match=${encodeURIComponent(defaultDestination.trim())}`)
      .then((r) => (r.ok ? r.json() : { match: null }))
      .then((res) => {
        if (!active || !res?.match) return;
        const m = res.match as {
          kecCode: string;
          kecName: string;
          desaCode: string;
          desaName: string;
          formattedDestination: string;
        };
        setAutoMatchedWilayah(m);
        setSpkrtForm((prev) =>
          prev.kecCode
            ? prev
            : {
                ...prev,
                kecCode: m.kecCode,
                kecName: m.kecName,
                desaCode: m.desaCode,
                desaName: m.desaName,
              }
        );
        if (m.formattedDestination) {
          setDestination(m.formattedDestination);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialLhp, defaultDestination]);

  // Terapkan auto-match wilayah ke field WILAYAH_GARUT pada Custom Form Builder saat tim sudah dimuat
  useEffect(() => {
    if (
      initialLhp ||
      !autoMatchedWilayah ||
      appliedCustomWilayahRef.current ||
      !isCustomBuilderForm ||
      !activeCustomSchema
    ) {
      return;
    }
    const wilayahField = activeCustomSchema.fields.find(
      (f) => f.type === "WILAYAH_GARUT"
    );
    if (!wilayahField) return;
    appliedCustomWilayahRef.current = true;
    setCustomFormValues((prev) => {
      if (prev[wilayahField.key]) return prev;
      return {
        ...prev,
        [wilayahField.key]: {
          kecCode: autoMatchedWilayah.kecCode,
          kecName: autoMatchedWilayah.kecName,
          desaCode: autoMatchedWilayah.desaCode,
          desaName: autoMatchedWilayah.desaName,
          slsCode: "",
          slsName: "",
        },
      };
    });
  }, [initialLhp, autoMatchedWilayah, isCustomBuilderForm, activeCustomSchema]);

  function handleSpkrtFormChange(next: Spkrt2027FormData) {
    setSpkrtForm(next);
    const autoDest = buildSpkrtDestination(next);
    if (autoDest) setDestination(autoDest);
    setPerihal(buildSpkrtPerihal(next));
    if (!narrativeEditedManually) {
      setReportContent(buildSpkrtLhpNarrative(next));
    }
  }

  function handleCustomFormChange(next: CustomFormValues) {
    setCustomFormValues(next);
    if (!activeCustomSchema) return;
    const autoDest = renderCustomTemplate(
      activeCustomSchema.destinationTemplate,
      activeCustomSchema,
      next
    );
    if (autoDest) setDestination(autoDest);
    const autoPerihal = renderCustomTemplate(
      activeCustomSchema.perihalTemplate,
      activeCustomSchema,
      next
    );
    if (autoPerihal) setPerihal(autoPerihal);
    if (!narrativeEditedManually) {
      setReportContent(
        renderCustomTemplate(
          activeCustomSchema.narrativeTemplate,
          activeCustomSchema,
          next
        )
      );
    }
  }

  function handleResetNarrativeToAuto() {
    setNarrativeEditedManually(false);
    if (isSpkrtForm) {
      setReportContent(buildSpkrtLhpNarrative(spkrtForm));
    } else if (isCustomBuilderForm && activeCustomSchema) {
      setReportContent(
        renderCustomTemplate(
          activeCustomSchema.narrativeTemplate,
          activeCustomSchema,
          customFormValues
        )
      );
    }
  }

  function handleTeamChange(newTeamId: string) {
    setTeamId(newTeamId);
    const chosen = teams.find((t) => t.id === newTeamId);
    if (chosen && !isEditing) {
      if (chosen.formType === "SPKRT_2027") {
        setPerihal(buildSpkrtPerihal(spkrtForm));
        if (!narrativeEditedManually) {
          setReportContent(buildSpkrtLhpNarrative(spkrtForm));
        }
      } else if (
        chosen.formType === "CUSTOM_BUILDER" &&
        chosen.formSchema &&
        chosen.formSchema.fields?.length > 0
      ) {
        const autoPerihal = renderCustomTemplate(
          chosen.formSchema.perihalTemplate,
          chosen.formSchema,
          customFormValues
        );
        setPerihal(autoPerihal || chosen.defaultPerihal);
        if (!narrativeEditedManually) {
          setReportContent(
            renderCustomTemplate(
              chosen.formSchema.narrativeTemplate,
              chosen.formSchema,
              customFormValues
            )
          );
        }
      } else {
        setPerihal(chosen.defaultPerihal);
      }
    }
  }

  async function uploadPhotoToServer(
    lhpId: string,
    payload: ExtractedPhotoPayload,
    caption: string
  ): Promise<SavedPhoto | null> {
    const fd = new FormData();
    fd.append("file", payload.file);
    fd.append("source", payload.source);
    fd.append("caption", caption);
    if (payload.latitude !== null) fd.append("latitude", String(payload.latitude));
    if (payload.longitude !== null)
      fd.append("longitude", String(payload.longitude));
    if (payload.accuracyMeters !== null)
      fd.append("accuracyMeters", String(payload.accuracyMeters));
    if (payload.capturedAt) fd.append("capturedAt", payload.capturedAt);
    if (payload.exifDevice) fd.append("exifDevice", payload.exifDevice);

    const res = await fetch(`/api/lhps/${lhpId}/photos`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const d = await res.json();
      throw new Error(d.error || "Gagal mengunggah foto");
    }
    const d = await res.json();
    return d.photo;
  }

  async function handleProcessedPhoto(processed: ExtractedPhotoPayload) {
    if (processed.gpsDiagnostic) {
      setPhotoDiagnosticNotice(processed.gpsDiagnostic);
    } else {
      setPhotoDiagnosticNotice("");
    }

    if (initialLhp?.id) {
      setProcessingPhoto(true);
      setGpsStatusText("Mengunggah foto ke server...");
      try {
        const uploaded = await uploadPhotoToServer(
          initialLhp.id,
          processed,
          ""
        );
        if (uploaded) {
          setSavedPhotos((prev) => [...prev, uploaded]);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal mengunggah foto"
        );
      } finally {
        setProcessingPhoto(false);
        setGpsStatusText("");
      }
    } else {
      setPendingPhotos((prev) => [
        ...prev,
        {
          ...processed,
          tempId: `${Date.now()}-${Math.random()}`,
          previewUrl: URL.createObjectURL(processed.file),
          caption: "",
        },
      ]);
    }
  }

  /**
   * Menerima plain File[] (SUDAH disalin dari FileList sebelum input di-reset!)
   * agar tidak pernah kosong saat menunggu await getLiveBrowserGps() di HP!
   */
  async function handleFilesSelected(
    pickedFiles: File[],
    source: "LIVE_CAMERA" | "UPLOAD"
  ) {
    const validImages = pickedFiles.filter(isImageFile);
    if (validImages.length === 0) {
      if (pickedFiles.length > 0) {
        setError("File yang dipilih harus berupa gambar (JPG/PNG/HEIC/WebP).");
      }
      return;
    }

    setProcessingPhoto(true);
    setError("");
    setPhotoDiagnosticNotice("");

    try {
      let liveGps: LiveGpsResult | null = null;

      if (source === "LIVE_CAMERA") {
        setGpsStatusText("Menyiapkan foto...");
        liveGps = await getLiveBrowserGps();
      }

      for (const rawFile of validImages) {
        setGpsStatusText(`Memproses foto ${rawFile.name}...`);
        const processed = await processPhotoBeforeUpload(
          rawFile,
          source,
          liveGps
        );

        if (processed.gpsDiagnostic) {
          setPhotoDiagnosticNotice(processed.gpsDiagnostic);
        }

        if (initialLhp?.id) {
          const uploaded = await uploadPhotoToServer(
            initialLhp.id,
            processed,
            ""
          );
          if (uploaded) {
            setSavedPhotos((prev) => [...prev, uploaded]);
          }
        } else {
          setPendingPhotos((prev) => [
            ...prev,
            {
              ...processed,
              tempId: `${Date.now()}-${Math.random()}`,
              previewUrl: URL.createObjectURL(processed.file),
              caption: "",
            },
          ]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses foto");
    } finally {
      setProcessingPhoto(false);
      setGpsStatusText("");
    }
  }

  async function handleDeleteSavedPhoto(photoId: string) {
    if (!initialLhp?.id) return;
    const res = await fetch(
      `/api/lhps/${initialLhp.id}/photos/${photoId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setSavedPhotos((prev) => prev.filter((p) => p.id !== photoId));
      toast.success("Foto dihapus", "Foto dokumentasi telah dihapus dari LHP.");
    }
  }

  function requestDeleteSavedPhoto(photoId: string) {
    setConfirmState({
      open: true,
      title: "Hapus Foto Dokumentasi?",
      description:
        "Foto ini akan dihapus permanen dari LHP beserta data geolokasinya. Yakin ingin menghapus?",
      confirmLabel: "Ya, Hapus Foto",
      variant: "danger",
      onConfirm: () => handleDeleteSavedPhoto(photoId),
    });
  }

  function handleRemovePendingPhoto(tempId: string) {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.tempId === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.tempId !== tempId);
    });
  }

  function requestRemovePendingPhoto(tempId: string) {
    setConfirmState({
      open: true,
      title: "Hapus Foto dari Daftar?",
      description:
        "Foto yang baru Anda ambil/pilih ini akan dibatalkan dan dihapus dari daftar unggahan.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
      onConfirm: () => handleRemovePendingPhoto(tempId),
    });
  }

  function requestRemovePendingBankPhoto(bankId: string) {
    setConfirmState({
      open: true,
      title: "Lepas Foto Bank Foto dari LHP Ini?",
      description:
        "Foto tidak jadi dilampirkan ke LHP ini, namun tetap tersimpan aman di Bank Foto Lapangan Anda.",
      confirmLabel: "Ya, Lepas",
      variant: "warning",
      onConfirm: () => {
        setPendingBankPhotos((prev) => prev.filter((b) => b.id !== bankId));
      },
    });
  }

  async function handleConfirmPickFromBank() {
    if (bankModalSelectedIds.length === 0) return;
    setError("");

    if (initialLhp?.id) {
      setAttachingBank(true);
      try {
        const res = await fetch(`/api/lhps/${initialLhp.id}/photos/from-bank`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fieldPhotoIds: bankModalSelectedIds }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Gagal melampirkan foto dari Bank Foto");
          return;
        }
        setSavedPhotos((prev) => [...prev, ...(data.photos || [])]);
        setBankPhotos((prev) =>
          prev.map((b) =>
            bankModalSelectedIds.includes(b.id)
              ? { ...b, usedInLhpId: initialLhp.id }
              : b
          )
        );
        setBankModalOpen(false);
        setBankModalSelectedIds([]);
        toast.success(
          "Foto berhasil dilampirkan",
          `${(data.photos || []).length} foto dari Bank Foto ditambahkan ke LHP.`
        );
      } finally {
        setAttachingBank(false);
      }
    } else {
      const picked = bankPhotos.filter((b) =>
        bankModalSelectedIds.includes(b.id)
      );
      setPendingBankPhotos((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        return [...prev, ...picked.filter((p) => !existingIds.has(p.id))];
      });
      setBankModalOpen(false);
      setBankModalSelectedIds([]);
    }
  }

  function requestFinalizeLhp() {
    setConfirmState({
      open: true,
      title:
        status === "FINAL" ? "Perbarui LHP Final?" : "Simpan & Finalisasi LHP?",
      description:
        "Pastikan tanggal tugas, tujuan, narasi laporan, dan foto dokumentasi sudah benar. Anda tetap bisa mengeditnya kembali nanti bila diperlukan.",
      confirmLabel: status === "FINAL" ? "Ya, Perbarui" : "Ya, Finalisasi",
      variant: "primary",
      onConfirm: () => handleSubmit("FINAL"),
    });
  }

  async function runConfirmedAction() {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setConfirmLoading(false);
      setConfirmState(null);
    }
  }

  async function handleSubmit(targetStatus: "DRAFT" | "FINAL") {
    setError("");
    setNotice("");

    if (!teamId) {
      setError("Pilih Tim / Kegiatan terlebih dahulu.");
      return;
    }
    if (!destination.trim()) {
      setError("Tujuan perjalanan dinas wajib diisi.");
      return;
    }
    if (dateWarning && !dateWarning.allowed) {
      setError(dateWarning.reason || "Tanggal ini tidak dapat digunakan.");
      return;
    }

    setSaving(true);
    try {
      let lhpId = initialLhp?.id;

      if (!lhpId) {
        const res = await fetch("/api/lhps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamId,
            taskDate,
            destination,
            perihal,
            reportContent,
            formData: isSpkrtForm
              ? spkrtForm
              : isCustomBuilderForm
                ? customFormValues
                : null,
            status: targetStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = data.error || "Gagal menyimpan LHP";
          setError(msg);
          toast.error("Gagal menyimpan LHP", msg);
          setSaving(false);
          return;
        }
        lhpId = data.lhp.id;

        let failedPhotoCount = 0;
        for (const pending of pendingPhotos) {
          try {
            await uploadPhotoToServer(lhpId!, pending, pending.caption);
          } catch {
            failedPhotoCount++;
          }
        }

        if (pendingBankPhotos.length > 0) {
          try {
            const bankRes = await fetch(`/api/lhps/${lhpId!}/photos/from-bank`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fieldPhotoIds: pendingBankPhotos.map((b) => b.id),
              }),
            });
            if (!bankRes.ok) {
              failedPhotoCount += pendingBankPhotos.length;
            }
          } catch {
            failedPhotoCount += pendingBankPhotos.length;
          }
        }

        if (failedPhotoCount > 0) {
          toast.info(
            "LHP tersimpan, namun sebagian foto belum terunggah",
            `${failedPhotoCount} foto gagal terkirim. Silakan lampirkan ulang fotonya di halaman LHP ini.`
          );
        } else {
          toast.success(
            targetStatus === "FINAL"
              ? "LHP berhasil difinalisasi!"
              : "Draft LHP berhasil disimpan!",
            targetStatus === "FINAL"
              ? "Dokumen Word & PDF sudah siap diunduh."
              : "Anda dapat melanjutkan pengisian kapan saja."
          );
        }

        router.push(
          `/lhp/${lhpId}?saved=${targetStatus === "FINAL" ? "final" : "draft"}`
        );
        router.refresh();
        return;
      } else {
        const res = await fetch(`/api/lhps/${lhpId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamId,
            taskDate,
            destination,
            perihal,
            reportContent,
            formData: isSpkrtForm
              ? spkrtForm
              : isCustomBuilderForm
                ? customFormValues
                : null,
            status: targetStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = data.error || "Gagal memperbarui LHP";
          setError(msg);
          toast.error("Gagal memperbarui LHP", msg);
          setSaving(false);
          return;
        }
        setStatus(targetStatus);
        const successMsg =
          targetStatus === "FINAL"
            ? "LHP berhasil difinalisasi! Silakan unduh DOCX atau PDF."
            : "Draft LHP tersimpan.";
        setNotice(successMsg);
        toast.success(
          targetStatus === "FINAL"
            ? "LHP berhasil difinalisasi!"
            : "Draft LHP diperbarui",
          targetStatus === "FINAL"
            ? "Silakan klik tombol Unduh PDF atau Word di bawah."
            : "Perubahan draft telah disimpan."
        );
        if (targetStatus === "FINAL") {
          setTimeout(() => scrollToExportPanel(), 150);
        }
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Reusable Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        loading={confirmLoading}
        onConfirm={runConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />

      {/* Bank Foto Picker Modal */}
      {bankModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Images className="w-4 h-4 text-sky-700" />
                  Pilih dari Bank Foto Lapangan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih satu atau beberapa foto yang sudah Anda simpan di Bank
                  Foto Lapangan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBankModalOpen(false);
                  setBankModalSelectedIds([]);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1">
              {bankPhotos.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Images className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Belum ada foto di Bank Foto Lapangan
                  </p>
                  <p className="text-xs text-slate-500">
                    Buka menu Bank Foto atau tombol Jepret Bukti di Beranda saat
                    Anda di lokasi kegiatan.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {bankPhotos.map((bp) => {
                    const checked = bankModalSelectedIds.includes(bp.id);
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() =>
                          setBankModalSelectedIds((prev) =>
                            prev.includes(bp.id)
                              ? prev.filter((x) => x !== bp.id)
                              : [...prev, bp.id]
                          )
                        }
                        className={`text-left rounded-xl border-2 overflow-hidden transition cursor-pointer ${
                          checked
                            ? "border-sky-600 ring-2 ring-sky-200 bg-sky-50/40"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="relative h-32 bg-slate-200">
                          <img
                            src={bp.imageUrl}
                            alt="Bank Foto"
                            className="w-full h-full object-cover"
                          />
                          <div
                            className={`absolute top-2 left-2 w-5 h-5 rounded-md border-2 flex items-center justify-center ${
                              checked
                                ? "bg-sky-600 border-sky-600 text-white"
                                : "bg-white/90 border-slate-300 text-transparent"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        </div>
                        <div className="p-2 space-y-0.5">
                          <div className="text-[11px] font-bold text-slate-800 truncate">
                            {formatIndonesianDateTime(bp.capturedAt)}
                          </div>
                          {bp.locationLabel && (
                            <div className="text-[10px] text-sky-700 font-medium truncate">
                              {bp.locationLabel}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500 truncate">
                            {bp.usedInLhpId
                              ? "Sudah pernah dipakai"
                              : "Belum dipakai"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">
                {bankModalSelectedIds.length} foto dipilih
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBankModalOpen(false);
                    setBankModalSelectedIds([]);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={bankModalSelectedIds.length === 0 || attachingBank}
                  onClick={handleConfirmPickFromBank}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {attachingBank && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Lampirkan {bankModalSelectedIds.length > 0 ? `(${bankModalSelectedIds.length})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Live Camera Modal with Real-Time GPS Lock */}
      <LiveCameraModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(payload) => handleProcessedPhoto(payload)}
        onFallbackNativeCamera={() => nativeCameraInputRef.current?.click()}
      />

      {/* Hidden Native Camera Fallback Input */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        disabled={processingPhoto}
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          if (picked.length > 0) {
            handleFilesSelected(picked, "LIVE_CAMERA");
          }
        }}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href={readOnly ? "/monitoring" : "/dashboard"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            {readOnly
              ? `Detail LHP — ${initialLhp?.userName || ""}`
              : isEditing
                ? "Edit Laporan Hasil Perjalanan"
                : "Buat LHP Baru"}
          </h1>
        </div>

        {isEditing && initialLhp && (
          <button
            type="button"
            onClick={scrollToExportPanel}
            className="inline-flex items-center gap-2 self-start sm:self-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Unduh PDF / Word
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {!readOnly && !hasSignature && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              Anda belum menyimpan tanda tangan digital. Kotak tanda tangan di
              DOCX/PDF akan kosong sampai Anda menyimpannya di halaman Profil.
            </span>
          </div>
          <Link
            href="/profile"
            className="font-bold underline shrink-0 text-amber-900"
          >
            Atur TTD Sekarang
          </Link>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Main Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tim / Nama Kegiatan *
            </label>
            <select
              value={teamId}
              disabled={readOnly}
              onChange={(e) => handleTeamChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
            >
              <option value="">-- Pilih Tim Kegiatan --</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tanggal Tugas * (Maks 1 LHP / Hari)
            </label>
            <input
              type="date"
              value={taskDate}
              disabled={readOnly}
              onChange={(e) => setTaskDate(e.target.value)}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:outline-none focus:ring-2 ${
                dateWarning && !dateWarning.allowed
                  ? "border-red-400 bg-red-50 focus:ring-red-500"
                  : dateWarning?.warnings && dateWarning.warnings.length > 0
                    ? "border-amber-400 bg-amber-50/60 focus:ring-amber-500"
                    : "border-slate-300 focus:ring-sky-600"
              }`}
            />
          </div>
        </div>

        {/* Hard block ONLY for duplicate LHP on same day */}
        {dateWarning && !dateWarning.allowed && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div>
              <div className="font-bold">Tanggal Tidak Dapat Digunakan</div>
              <p className="mt-0.5">{dateWarning.reason}</p>
              {dateWarning.existingLhpId && (
                <Link
                  href={`/lhp/${dateWarning.existingLhpId}`}
                  className="inline-block mt-1 font-bold underline"
                >
                  Buka LHP yang sudah ada di tanggal ini →
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Soft Warning from Admin Calendar Markers (Does NOT block LHP creation) */}
        {dateWarning &&
          dateWarning.allowed &&
          dateWarning.warnings &&
          dateWarning.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                Peringatan Agenda Tanggal Ini (Tetap Bisa Membuat LHP)
              </div>
              <ul className="space-y-1 pl-6 list-disc">
                {dateWarning.warnings.map((w) => (
                  <li key={w.id}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

        {/* Kuesioner Khusus SPKRT 2027 atau Custom Form Builder */}
        {isSpkrtForm && (
          <SpkrtFormSection
            value={spkrtForm}
            onChange={handleSpkrtFormChange}
            readOnly={readOnly}
            narrativeEditedManually={narrativeEditedManually}
            onResetNarrativeToAuto={handleResetNarrativeToAuto}
          />
        )}

        {isCustomBuilderForm && activeCustomSchema && (
          <CustomFormSection
            schema={activeCustomSchema}
            values={customFormValues}
            onChange={handleCustomFormChange}
            readOnly={readOnly}
            narrativeEditedManually={narrativeEditedManually}
            onResetNarrativeToAuto={handleResetNarrativeToAuto}
          />
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Tujuan *{" "}
            {hasStructuredForm && (
              <span className="font-normal text-sky-700">
                (Terisi otomatis dari Form, bisa diedit)
              </span>
            )}
          </label>
          <input
            type="text"
            value={destination}
            disabled={readOnly}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Contoh: Desa Cintakarya, Kecamatan Samarang"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Perihal *{" "}
            {hasStructuredForm && (
              <span className="font-normal text-sky-700">
                (Terisi otomatis dari Form)
              </span>
            )}
          </label>
          <input
            type="text"
            value={perihal}
            disabled={readOnly}
            onChange={(e) => setPerihal(e.target.value)}
            placeholder="Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Laporan Kegiatan{" "}
            {hasStructuredForm && (
              <span className="font-normal text-sky-700">
                (Terisi otomatis dari Form — tetap bisa dirapikan manual)
              </span>
            )}
          </label>
          <textarea
            rows={hasStructuredForm ? 10 : 7}
            value={reportContent}
            disabled={readOnly}
            onChange={(e) => {
              setReportContent(e.target.value);
              if (hasStructuredForm) setNarrativeEditedManually(true);
            }}
            placeholder="Ceritakan kronologi kegiatan lapangan Anda di sini. Jika sedang di lapangan, Anda bisa mengisi poin singkat dulu, simpan sebagai Draft, lalu lengkapi di laptop..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Photo Documentation Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="font-bold text-slate-900">Foto Dokumentasi</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ambil foto langsung saat kegiatan, pilih dari Bank Foto Lapangan,
            atau unggah foto dari galeri/komputer. Foto dikompres otomatis agar
            ringan.
          </p>
        </div>

        {!readOnly && (
          <div className="grid sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={processingPhoto}
              onClick={() => setCameraModalOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer shadow-xs transition"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Ambil Foto Langsung</span>
            </button>

            <button
              type="button"
              disabled={processingPhoto}
              onClick={() => setBankModalOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-semibold cursor-pointer transition"
            >
              <Images className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Pilih dari Bank Foto
                {bankPhotos.filter((b) => !b.usedInLhpId).length > 0
                  ? ` (${bankPhotos.filter((b) => !b.usedInLhpId).length})`
                  : ""}
              </span>
            </button>

            <label className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-500 hover:bg-sky-50/50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer transition">
              <ImagePlus className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Upload Foto / File</span>
              <input
                type="file"
                multiple
                className="hidden"
                disabled={processingPhoto}
                onChange={(e) => {
                  const picked = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (picked.length > 0) {
                    handleFilesSelected(picked, "UPLOAD");
                  }
                }}
              />
            </label>
          </div>
        )}

        {processingPhoto && (
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            {gpsStatusText || "Memproses foto..."}
          </div>
        )}

        {showGpsInfo && photoDiagnosticNotice && (
          <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{photoDiagnosticNotice}</span>
          </div>
        )}

        {/* Saved & Pending Photos Grid */}
        {(savedPhotos.length > 0 ||
          pendingPhotos.length > 0 ||
          pendingBankPhotos.length > 0) && (
          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            {savedPhotos.map((photo) => (
              <div
                key={photo.id}
                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={photo.imageUrl}
                    alt={photo.caption || "Foto LHP"}
                    className="w-full h-full object-cover"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => requestDeleteSavedPhoto(photo.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                      title="Hapus foto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="p-3 space-y-1.5 text-xs">
                  {(() => {
                    const stamp = formatPhotoStamp(
                      photo.locationLabel,
                      photo.capturedAt
                    );
                    return stamp ? (
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-800 font-medium leading-snug">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block mb-0.5">
                          Teks tercetak di bawah foto LHP:
                        </span>
                        {stamp}
                      </div>
                    ) : null;
                  })()}
                  {showGpsInfo && (
                    <>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {photo.gpsStatus === "VERIFIED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                            <MapPin className="w-3 h-3" /> GPS Terverifikasi
                            {photo.accuracyMeters
                              ? ` (±${Math.round(photo.accuracyMeters)}m)`
                              : ""}
                          </span>
                        ) : photo.gpsStatus === "DATE_MISMATCH" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800">
                            <AlertTriangle className="w-3 h-3" /> Tanggal Foto
                            Beda
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-slate-200 text-slate-700">
                            Tanpa Metadata GPS
                          </span>
                        )}
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          {photo.source === "LIVE_CAMERA"
                            ? "Kamera Live"
                            : "Upload Galeri"}
                        </span>
                      </div>

                      {photo.latitude !== null && photo.longitude !== null && (
                        <a
                          href={`https://www.google.com/maps?q=${photo.latitude},${photo.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 hover:underline font-mono text-[11px]"
                        >
                          {photo.latitude.toFixed(6)},{" "}
                          {photo.longitude.toFixed(6)}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Waktu foto: {formatIndonesianDateTime(photo.capturedAt)}
                    {showGpsInfo && photo.exifDevice
                      ? ` · ${photo.exifDevice}`
                      : ""}
                  </div>
                </div>
              </div>
            ))}

            {pendingBankPhotos.map((bp) => (
              <div
                key={bp.id}
                className="rounded-xl border-2 border-emerald-300 overflow-hidden bg-emerald-50/40 flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={bp.imageUrl}
                    alt="Foto dari Bank Foto"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => requestRemovePendingBankPhoto(bp.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                    title="Lepas dari LHP ini"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold">
                    Dari Bank Foto Lapangan
                  </span>
                </div>
                <div className="p-3 space-y-1.5 text-xs">
                  {(() => {
                    const stamp = formatPhotoStamp(
                      bp.locationLabel,
                      bp.capturedAt
                    );
                    return stamp ? (
                      <div className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5 text-[11px] text-slate-800 font-medium leading-snug">
                        {stamp}
                      </div>
                    ) : null;
                  })()}
                  <div className="text-[11px] text-emerald-700 font-medium">
                    Akan langsung dilampirkan saat Anda klik Simpan.
                  </div>
                </div>
              </div>
            ))}

            {pendingPhotos.map((p) => (
              <div
                key={p.tempId}
                className="rounded-xl border-2 border-sky-200 overflow-hidden bg-sky-50/40 flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={p.previewUrl}
                    alt="Preview foto baru"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => requestRemovePendingPhoto(p.tempId)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                    title="Hapus foto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px]">
                    {p.originalSizeKb}KB → {p.compressedSizeKb}KB
                  </span>
                </div>
                <div className="p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    {p.latitude !== null && p.longitude !== null ? (
                      isGpsAccurateForLabel(p.accuracyMeters) ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                          <MapPin className="w-3 h-3" /> GPS Terkunci
                          {p.accuracyMeters
                            ? ` (±${Math.round(p.accuracyMeters)}m)`
                            : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800">
                          <AlertTriangle className="w-3 h-3" /> Akurasi kasar
                          (&gt;{MAX_ACCURATE_GPS_METERS}m)
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-slate-200 text-slate-700">
                        Tanpa GPS (cetak waktu saja)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    Waktu foto: {formatIndonesianDateTime(p.capturedAt)}
                  </div>
                  <div className="text-[11px] text-sky-700 font-medium">
                    {p.latitude !== null &&
                    p.longitude !== null &&
                    isGpsAccurateForLabel(p.accuracyMeters)
                      ? "Nama Desa & Kecamatan akan terdeteksi otomatis saat Simpan."
                      : "Siap diunggah saat Anda klik Simpan."}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={saving || (dateWarning !== null && !dateWarning.allowed)}
            onClick={() => handleSubmit("DRAFT")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-semibold cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Simpan sebagai Draft
          </button>

          <button
            type="button"
            disabled={saving || (dateWarning !== null && !dateWarning.allowed)}
            onClick={requestFinalizeLhp}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {status === "FINAL" ? "Perbarui LHP Final" : "Simpan & Finalisasi"}
          </button>
        </div>
      )}

      {/* Spotlight Export Panel — Tampil menonjol tepat di bagian bawah setelah LHP tersimpan */}
      {isEditing && initialLhp && (
        <div
          ref={exportSectionRef}
          className={`rounded-2xl border-2 p-5 sm:p-6 transition-all duration-300 ${
            status === "FINAL"
              ? "border-emerald-300 bg-gradient-to-br from-emerald-50/95 via-white to-sky-50/90 shadow-md"
              : "border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-slate-50 shadow-sm"
          } ${
            highlightExport
              ? "ring-4 ring-emerald-400/40 scale-[1.005]"
              : ""
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                  status === "FINAL"
                    ? "bg-emerald-600 text-white"
                    : "bg-sky-700 text-white"
                }`}
              >
                {status === "FINAL" ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {status === "FINAL"
                      ? "Dokumen LHP Siap Diunduh!"
                      : "Unduh Dokumen (Status Draft)"}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      status === "FINAL"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {status === "FINAL" ? "FINAL" : "DRAFT"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Pilih format <strong>PDF</strong> (siap cetak / kirim) atau{" "}
                  <strong>Word (.docx)</strong> jika masih perlu diedit manual.
                </p>
              </div>
            </div>
          </div>

          {hasStructuredForm ? (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {/* Kartu 1: LHP Saja */}
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-3 shadow-2xs">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    1. Lembar LHP Saja
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    1 halaman A4 rapi berisi uraian kegiatan, foto dokumentasi,
                    dan tanda tangan (cocok untuk lampiran SPJ).
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <DownloadButton
                    url={`/api/lhps/${initialLhp.id}/pdf?mode=lhp`}
                    fallbackFileName={`LHP_${taskDate}.pdf`}
                    label="Unduh PDF"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-xs transition"
                  />
                  <DownloadButton
                    url={`/api/lhps/${initialLhp.id}/docx?mode=lhp`}
                    fallbackFileName={`LHP_${taskDate}.docx`}
                    label="Unduh Word"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold shadow-xs transition"
                  />
                </div>
              </div>

              {/* Kartu 2: Form + LHP Lengkap */}
              <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-4 flex flex-col justify-between gap-3 shadow-2xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-sky-950">
                      2. Paket Lengkap (Form + LHP)
                    </span>
                  </div>
                  <p className="text-xs text-sky-900/75 mt-0.5">
                    Kuesioner pengawasan lengkap dengan kop logo + lembar LHP di
                    halaman terakhir.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <DownloadButton
                    url={`/api/lhps/${initialLhp.id}/pdf?mode=full`}
                    fallbackFileName={`FORM_DAN_LHP_${taskDate}.pdf`}
                    label="Unduh PDF"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-xs transition"
                  />
                  <DownloadButton
                    url={`/api/lhps/${initialLhp.id}/docx?mode=full`}
                    fallbackFileName={`FORM_DAN_LHP_${taskDate}.docx`}
                    label="Unduh Word"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold shadow-xs transition"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <DownloadButton
                url={`/api/lhps/${initialLhp.id}/pdf`}
                fallbackFileName={`LHP_${taskDate}.pdf`}
                label="Unduh Dokumen PDF (Siap Cetak)"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm transition"
              />
              <DownloadButton
                url={`/api/lhps/${initialLhp.id}/docx`}
                fallbackFileName={`LHP_${taskDate}.docx`}
                label="Unduh Dokumen Word (.docx)"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold shadow-sm transition"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
