import { useEffect, useRef, useState } from "react";
import {
  FaArrowLeft,
  FaBuilding,
  FaCamera,
  FaCheckCircle,
  FaCloudUploadAlt,
  FaCodeBranch,
  FaExclamationTriangle,
  FaEye,
  FaEyeSlash,
  FaIdBadge,
  FaKey,
  FaLaptop,
  FaLock,
  FaPaste,
  FaSave,
  FaSearchPlus,
  FaShieldAlt,
  FaSpinner,
  FaTelegramPlane,
  FaTrashAlt,
  FaUser,
  FaUserShield,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import {
  getMyAccountProfile,
  updateMyAccountProfile,
  updateMyAccountProfilePhoto,
} from "../../services/accounts";
import { listTelegramBots } from "../../services/lostModes";
import CustomSelect from "../contract/applicent/components/create_contract/CustomSelect";
import OrganizationPhotoViewer from "../teams/components/OrganizationPhotoViewer";
import "./Profile.css";

const PROFILE_MAX_DEVICES_LIMIT = 3;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

function isImageFileCandidate(file) {
  if (!file) return false;
  if (typeof file.type === "string" && file.type.startsWith("image/")) {
    return true;
  }
  return IMAGE_EXTENSION_PATTERN.test(String(file.name || ""));
}

function extractClipboardImageFile(clipboardData) {
  const items = Array.from(clipboardData?.items || []);
  for (const item of items) {
    if (item.kind !== "file") continue;
    const file = item.getAsFile();
    if (isImageFileCandidate(file)) return file;
  }
  const files = Array.from(clipboardData?.files || []);
  return files.find(isImageFileCandidate) || null;
}

function extractDroppedImageFile(dataTransfer) {
  const files = Array.from(dataTransfer?.files || []);
  if (!files.length) return null;
  return files.find(isImageFileCandidate) || files[0];
}

function hasDraggedFiles(dataTransfer) {
  return Array.from(dataTransfer?.types || []).includes("Files");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read the selected image"));
    reader.onerror = () =>
      reject(new Error("Could not read the selected image"));
    reader.readAsDataURL(file);
  });
}

function convertImageFileToPngDataUrl(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) {
          reject(new Error("Choose a JPEG, PNG, WebP, or GIF image."));
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Could not process the selected image."));
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Choose a JPEG, PNG, WebP, or GIF image."));
    };
    image.src = objectUrl;
  });
}

function estimateBase64DataUrlBytes(dataUrl) {
  const commaIndex = String(dataUrl || "").indexOf(",");
  if (commaIndex === -1) return 0;
  const base64 = dataUrl.slice(commaIndex + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

const EMPTY_FORM = {
  currentPassword: "",
  password: "",
  confirmPassword: "",
  maxDeviceSessions: "1",
  twoFactorEnabled: false,
  telegramBotId: "",
  telegramChatId: "",
};

function getId(value) {
  return String(value?._id || value || "");
}

function getSubBrandNames(account) {
  const subBrands = account.subBrandIds?.length
    ? account.subBrandIds
    : account.subBrandId
      ? [account.subBrandId]
      : [];
  return (
    subBrands
      .map((subBrand) => subBrand.name)
      .filter(Boolean)
      .join(", ") || "—"
  );
}

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function ProfileSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Enable two-factor authentication"
      onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-all duration-200 ${
        checked
          ? "border-blue-700 bg-gradient-to-r from-blue-800 to-indigo-700 shadow-inner"
          : "border-slate-300 bg-slate-200"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const shellRef = useRef(null);
  const photoInputRef = useRef(null);
  const dragDepthRef = useRef(0);
  const savingPhotoRef = useRef(false);
  const processPhotoFileRef = useRef(null);
  const [account, setAccount] = useState(null);
  const [bots, setBots] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMyAccountProfile(), listTelegramBots()])
      .then(([profile, botOptions]) => {
        if (cancelled) return;
        setAccount(profile);
        setBots(botOptions);
        setForm({
          ...EMPTY_FORM,
          maxDeviceSessions: String(Number(profile.maxDeviceSessions) || 1),
          twoFactorEnabled: Boolean(profile.twoFactorEnabled),
          telegramBotId: getId(profile.telegramBotId),
          telegramChatId:
            profile.telegramChatIds?.[0] || profile.telegramChatId || "",
        });
      })
      .catch((requestError) => {
        if (!cancelled)
          setError(requestError.message || "Could not load Account Profile");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePointerMove = (event) => {
    const shell = shellRef.current;
    if (!shell) return;
    const rect = shell.getBoundingClientRect();
    shell.style.setProperty(
      "--px",
      `${Math.round(event.clientX - rect.left)}px`,
    );
    shell.style.setProperty(
      "--py",
      `${Math.round(event.clientY - rect.top)}px`,
    );
  };

  const applyProfilePhoto = async (nextImageData) => {
    if (savingPhotoRef.current) return;
    setError("");
    setMessage("");
    savingPhotoRef.current = true;
    setSavingPhoto(true);
    try {
      const updatedAccount = await updateMyAccountProfilePhoto(nextImageData);
      setAccount(updatedAccount);
      window.dispatchEvent(
        new CustomEvent("account-profile-updated", {
          detail: { profileImage: updatedAccount.profileImage || "" },
        }),
      );
      setMessage(
        updatedAccount.profileImage
          ? "Profile photo updated successfully."
          : "Profile photo removed.",
      );
    } catch (requestError) {
      setError(requestError.message || "Could not update Profile photo");
    } finally {
      savingPhotoRef.current = false;
      setSavingPhoto(false);
    }
  };

  const processPhotoFile = async (file) => {
    if (!file || savingPhotoRef.current) return;

    if (!isImageFileCandidate(file)) {
      setError("Choose a JPEG, PNG, WebP, or GIF image.");
      return;
    }

    const isDirectlySupported = IMAGE_TYPES.includes(file.type);
    if (isDirectlySupported && file.size > MAX_IMAGE_SIZE_BYTES) {
      setError("Profile photo must be 5 MB or smaller.");
      return;
    }

    setError("");
    setMessage("");

    try {
      const imageData = isDirectlySupported
        ? await readFileAsDataUrl(file)
        : await convertImageFileToPngDataUrl(file);
      if (estimateBase64DataUrlBytes(imageData) > MAX_IMAGE_SIZE_BYTES) {
        setError("Profile photo must be 5 MB or smaller.");
        return;
      }
      await applyProfilePhoto(imageData);
    } catch (readError) {
      setError(readError.message || "Could not read the selected image.");
    }
  };

  processPhotoFileRef.current = processPhotoFile;

  useEffect(() => {
    const handleWindowPaste = (event) => {
      if (loading || !account || savingPhotoRef.current || photoPreview) return;
      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      const plainText = event.clipboardData?.getData("text/plain") || "";
      if (isEditable && plainText) return;

      const imageFile = extractClipboardImageFile(event.clipboardData);
      if (!imageFile) return;

      event.preventDefault();
      void processPhotoFileRef.current?.(imageFile);
    };

    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [loading, account, photoPreview]);

  const handlePhotoFileChange = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    await processPhotoFile(file);
  };

  const handleDragEnter = (event) => {
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    if (!savingPhotoRef.current && !photoPreview) {
      setIsDraggingPhoto(true);
    }
  };

  const handleDragOver = (event) => {
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect =
        savingPhotoRef.current || photoPreview ? "none" : "copy";
    }
  };

  const handleDragLeave = (event) => {
    if (!hasDraggedFiles(event.dataTransfer)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingPhoto(false);
    }
  };

  const handleDrop = (event) => {
    dragDepthRef.current = 0;
    setIsDraggingPhoto(false);
    if (!hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (savingPhotoRef.current || photoPreview) return;
    const file = extractDroppedImageFile(event.dataTransfer);
    if (file) void processPhotoFile(file);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!form.currentPassword) {
      setError("Enter your current password to save Account settings");
      return;
    }
    if (form.password && form.password.length < 8) {
      setError("New password must be at least 8 characters");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("New password and confirmation do not match");
      return;
    }
    const currentMaxDevices = Number(account?.maxDeviceSessions) || 1;
    const parsedMaxDevices = Number(form.maxDeviceSessions);
    if (
      !Number.isInteger(parsedMaxDevices) ||
      parsedMaxDevices < 1 ||
      (parsedMaxDevices !== currentMaxDevices &&
        parsedMaxDevices > PROFILE_MAX_DEVICES_LIMIT)
    ) {
      setError(`MaxDevice must be between 1 and ${PROFILE_MAX_DEVICES_LIMIT}.`);
      return;
    }
    const firstTelegramId = String(form.telegramChatId || "").trim();
    if (firstTelegramId && !/^-?\d{1,20}$/.test(firstTelegramId)) {
      setError(
        "Telegram ID must contain only digits and may start with a minus sign",
      );
      return;
    }
    if (form.twoFactorEnabled && (!form.telegramBotId || !firstTelegramId)) {
      setError("Select a Telegram Bot and enter a Telegram ID to enable 2FA");
      return;
    }

    const extraTelegramIds = (account?.telegramChatIds || []).slice(1);
    const nextTelegramChatIds = form.telegramBotId && firstTelegramId
      ? [...new Set([firstTelegramId, ...extraTelegramIds])]
      : [];

    setSaving(true);
    try {
      const updatedAccount = await updateMyAccountProfile({
        currentPassword: form.currentPassword,
        password: form.password,
        maxDeviceSessions: parsedMaxDevices,
        twoFactorEnabled: form.twoFactorEnabled,
        telegramBotId: form.telegramBotId || null,
        telegramChatId: firstTelegramId,
        telegramChatIds: nextTelegramChatIds,
      });
      setAccount(updatedAccount);
      setForm({
        ...EMPTY_FORM,
        maxDeviceSessions: String(
          Number(updatedAccount.maxDeviceSessions) || 1,
        ),
        twoFactorEnabled: Boolean(updatedAccount.twoFactorEnabled),
        telegramBotId: getId(updatedAccount.telegramBotId),
        telegramChatId:
          updatedAccount.telegramChatIds?.[0] ||
          updatedAccount.telegramChatId ||
          "",
      });
      setMessage("Account Profile updated successfully.");
    } catch (requestError) {
      setError(requestError.message || "Could not update Account Profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="profile-shell flex min-h-[calc(100vh-52px)] flex-1 items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm">
          <FaSpinner
            className="animate-spin text-blue-700"
            aria-hidden="true"
          />
          <span>Loading Account Profile…</span>
        </div>
      </main>
    );
  }

  if (!account) {
    return (
      <main className="profile-shell min-w-0 flex-1 p-6">
        <p
          className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-sm"
          role="alert"
        >
          {error || "Account Profile is unavailable."}
        </p>
      </main>
    );
  }

  const infoTiles = [
    {
      label: "Account ID",
      value: account.accountId,
      icon: FaIdBadge,
      iconTone: "bg-blue-100 text-blue-700",
    },
    {
      label: "Full Name",
      value: account.name,
      icon: FaUser,
      iconTone: "bg-indigo-100 text-indigo-700",
    },
    {
      label: "Username",
      value: account.username,
      icon: FaUserShield,
      iconTone: "bg-sky-100 text-sky-700",
    },
    {
      label: "Role",
      value: account.roleId?.name,
      icon: FaShieldAlt,
      iconTone: "bg-emerald-100 text-emerald-700",
    },
    {
      label: "Brand",
      value: account.brandId?.name,
      icon: FaBuilding,
      iconTone: "bg-violet-100 text-violet-700",
    },
    {
      label: "Subbrands",
      value: getSubBrandNames(account),
      icon: FaCodeBranch,
      iconTone: "bg-amber-100 text-amber-700",
    },
  ];

  const initials = getInitials(account.name);

  return (
    <main
      ref={shellRef}
      onMouseMove={handlePointerMove}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="profile-shell flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden"
    >
      <div className="profile-pointer-glow" aria-hidden="true" />

      {isDraggingPhoto && (
        <div
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-6 backdrop-blur-xs"
          aria-hidden="true"
        >
          <div className="profile-drop-card flex max-w-sm flex-col items-center rounded-2xl border-2 border-dashed border-sky-300 bg-slate-900/90 px-8 py-7 text-center text-white shadow-2xl">
            <FaCloudUploadAlt className="mb-3 animate-bounce text-4xl text-sky-300" />
            <p className="text-base font-bold">Drop image to set Profile photo</p>
            <p className="mt-1 text-xs text-slate-300">
              Supports JPEG, PNG, WebP, GIF (max 5 MB)
            </p>
          </div>
        </div>
      )}

      <div className="profile-scroll relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-5xl space-y-5">
          {/* Hero Header Card */}
          <section className="profile-enter overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_38px_-14px_rgba(15,23,42,0.16)]">
            <div className="profile-hero-banner px-5 py-6 text-white sm:px-7">
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    aria-label="Go back"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95"
                  >
                    <FaArrowLeft className="text-sm" />
                  </button>
                  <div className="relative shrink-0">
                    {account.profileImage ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreview({
                            name: account.name || "Account Profile",
                            position: account.roleId?.name || account.username || "",
                            imageData: account.profileImage,
                          })
                        }
                        className="profile-avatar-ring group cursor-zoom-in overflow-hidden p-0"
                        title="Click to view & zoom photo"
                        aria-label="View large profile photo"
                      >
                        <img
                          src={account.profileImage}
                          alt={account.name || "Account Profile"}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                        />
                        <span
                          className="absolute inset-0 flex items-center justify-center bg-slate-950/35 opacity-0 transition group-hover:opacity-100"
                          aria-hidden="true"
                        >
                          <FaSearchPlus className="text-base text-white" />
                        </span>
                      </button>
                    ) : (
                      <div className="profile-avatar-ring text-xl font-extrabold tracking-wide">
                        {initials || <FaUser />}
                      </div>
                    )}

                    <input
                      ref={photoInputRef}
                      type="file"
                      accept={IMAGE_TYPES.join(",")}
                      onChange={handlePhotoFileChange}
                      className="hidden"
                      aria-label="Upload profile photo"
                    />

                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={savingPhoto}
                      title="Upload or change profile photo"
                      aria-label="Upload or change profile photo"
                      className="absolute -right-1.5 -bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-blue-950 bg-white text-blue-900 shadow-md transition hover:scale-105 hover:bg-blue-50 active:scale-95 disabled:opacity-50"
                    >
                      {savingPhoto ? (
                        <FaSpinner className="animate-spin text-[11px]" aria-hidden="true" />
                      ) : (
                        <FaCamera className="text-[11px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                        {account.name || "Account Profile"}
                      </h1>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                        {account.roleId?.name || "Member"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-blue-100 sm:text-sm">
                      {account.username} · {account.accountId}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={savingPhoto}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 disabled:opacity-50"
                      >
                        <FaCamera className="text-[10px]" aria-hidden="true" />
                        <span>{account.profileImage ? "Change Photo" : "Upload Photo"}</span>
                      </button>
                      {account.profileImage && (
                        <button
                          type="button"
                          onClick={() => applyProfilePhoto("")}
                          disabled={savingPhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/35 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 backdrop-blur-sm transition hover:bg-rose-500/35 disabled:opacity-50"
                        >
                          <FaTrashAlt className="text-[10px]" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-blue-100/90">
                        <FaPaste className="text-[10px] text-sky-300" aria-hidden="true" />
                        <span>Drag &amp; drop or Ctrl+V</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white backdrop-blur-sm">
                    <FaLaptop
                      className="profile-icon-pulse text-sky-300"
                      aria-hidden="true"
                    />
                    <span>Max Devices: {form.maxDeviceSessions || 1}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold backdrop-blur-sm ${
                      form.twoFactorEnabled
                        ? "border-emerald-300/40 bg-emerald-500/20 text-emerald-100"
                        : "border-white/20 bg-white/10 text-slate-200"
                    }`}
                  >
                    <FaShieldAlt
                      className={
                        form.twoFactorEnabled
                          ? "profile-icon-pulse text-emerald-300"
                          : "text-slate-300"
                      }
                      aria-hidden="true"
                    />
                    <span>
                      2FA {form.twoFactorEnabled ? "Enabled" : "Disabled"}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Status Alerts */}
            {(error || message) && (
              <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-7">
                {error && (
                  <p
                    className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
                    role="alert"
                  >
                    <FaExclamationTriangle
                      className="shrink-0 animate-bounce text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </p>
                )}
                {message && (
                  <p
                    className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
                    role="status"
                  >
                    <FaCheckCircle
                      className="profile-icon-pulse shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{message}</span>
                  </p>
                )}
              </div>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-[0.95fr_1.25fr]">
            {/* Left Column: Account Information */}
            <section className="profile-section-card profile-enter profile-enter-delay-1 flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <span className="profile-section-icon bg-blue-50 text-blue-700">
                  <FaIdBadge className="text-lg" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Account Information
                  </h2>
                  <p className="text-xs text-slate-500">
                    Identity, brand access, and assigned role
                  </p>
                </div>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {infoTiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <div
                      key={tile.label}
                      className="profile-info-tile flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5"
                    >
                      <span
                        className={`profile-icon-pill ${tile.iconTone}`}
                        aria-hidden="true"
                      >
                        <Icon className="text-sm" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {tile.label}
                        </dt>
                        <dd className="mt-0.5 break-words text-sm font-semibold text-slate-800">
                          {tile.value || "—"}
                        </dd>
                      </div>
                    </div>
                  );
                })}
              </dl>
            </section>

            {/* Right Column: Security & Devices Form */}
            <form onSubmit={saveProfile} className="space-y-5">
              <section className="profile-section-card profile-enter profile-enter-delay-2 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <span className="profile-section-icon bg-indigo-50 text-indigo-700">
                    <FaLock
                      className="profile-icon-pulse text-base"
                      aria-hidden="true"
                    />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Security &amp; Devices
                    </h2>
                    <p className="text-xs text-slate-500">
                      Password, active device limit, and Telegram 2FA
                    </p>
                  </div>
                </div>

                {/* Password Fields */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    New Password
                    <div className="relative mt-1.5">
                      <FaKey
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type={showNewPassword ? "text" : "password"}
                        value={form.password}
                        onChange={(event) =>
                          setForm((value) => ({
                            ...value,
                            password: event.target.value,
                          }))
                        }
                        autoComplete="new-password"
                        minLength="8"
                        maxLength="128"
                        placeholder="Leave blank to keep current"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowNewPassword((visible) => !visible)
                        }
                        aria-label={
                          showNewPassword
                            ? "Hide new password"
                            : "Show new password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showNewPassword ? (
                          <FaEyeSlash aria-hidden="true" />
                        ) : (
                          <FaEye aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </label>
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Confirm New Password
                    <div className="relative mt-1.5">
                      <FaKey
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={form.confirmPassword}
                        onChange={(event) =>
                          setForm((value) => ({
                            ...value,
                            confirmPassword: event.target.value,
                          }))
                        }
                        autoComplete="new-password"
                        maxLength="128"
                        placeholder="Confirm new password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword((visible) => !visible)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showConfirmPassword ? (
                          <FaEyeSlash aria-hidden="true" />
                        ) : (
                          <FaEye aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </label>
                </div>

                {/* MaxDevice Control */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="profile-icon-pill bg-sky-100 text-sky-700">
                        <FaLaptop
                          className="profile-icon-pulse text-sm"
                          aria-hidden="true"
                        />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-800">
                          MaxDevice
                        </p>
                        <p className="text-xs text-slate-500">
                          Maximum active devices allowed (1 –{" "}
                          {PROFILE_MAX_DEVICES_LIMIT}).
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((value) => {
                            const current =
                              Number(value.maxDeviceSessions) || 1;
                            const next = Math.max(
                              1,
                              Math.min(PROFILE_MAX_DEVICES_LIMIT, current - 1),
                            );
                            return {
                              ...value,
                              maxDeviceSessions: String(next),
                            };
                          })
                        }
                        disabled={saving || Number(form.maxDeviceSessions) <= 1}
                        aria-label="Decrease MaxDevice"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-bold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50 active:scale-95 disabled:opacity-40"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={PROFILE_MAX_DEVICES_LIMIT}
                        step="1"
                        value={form.maxDeviceSessions}
                        aria-label="MaxDevice"
                        onFocus={(event) => {
                          const numeric = Number(form.maxDeviceSessions);
                          if (
                            !Number.isInteger(numeric) ||
                            numeric < 1 ||
                            numeric > PROFILE_MAX_DEVICES_LIMIT
                          ) {
                            setForm((value) => ({
                              ...value,
                              maxDeviceSessions: "1",
                            }));
                          }
                          event.currentTarget.select();
                        }}
                        onChange={(event) => {
                          const raw = event.target.value;
                          if (raw === "") {
                            setForm((value) => ({
                              ...value,
                              maxDeviceSessions: "",
                            }));
                            return;
                          }
                          const parsed = Math.trunc(Number(raw));
                          if (!Number.isFinite(parsed)) return;
                          const clamped = Math.max(
                            1,
                            Math.min(PROFILE_MAX_DEVICES_LIMIT, parsed),
                          );
                          setForm((value) => ({
                            ...value,
                            maxDeviceSessions: String(clamped),
                          }));
                        }}
                        onBlur={() => {
                          const parsed = Number(form.maxDeviceSessions);
                          if (!Number.isInteger(parsed) || parsed < 1) {
                            setForm((value) => ({
                              ...value,
                              maxDeviceSessions: "1",
                            }));
                          }
                        }}
                        className="h-9 w-16 rounded-xl border border-slate-200 bg-white px-2 text-center text-sm font-extrabold text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((value) => {
                            const current =
                              Number(value.maxDeviceSessions) || 0;
                            const next =
                              current < 1 || current > PROFILE_MAX_DEVICES_LIMIT
                                ? 1
                                : Math.min(
                                    PROFILE_MAX_DEVICES_LIMIT,
                                    current + 1,
                                  );
                            return {
                              ...value,
                              maxDeviceSessions: String(next),
                            };
                          })
                        }
                        disabled={
                          saving ||
                          Number(form.maxDeviceSessions) ===
                            PROFILE_MAX_DEVICES_LIMIT
                        }
                        aria-label="Increase MaxDevice"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-bold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50 active:scale-95 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2FA Toggle */}
                <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="flex items-center gap-3">
                    <span
                      className={`profile-icon-pill ${
                        form.twoFactorEnabled
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      <FaTelegramPlane
                        className={
                          form.twoFactorEnabled
                            ? "profile-telegram-float text-sm"
                            : "text-sm"
                        }
                        aria-hidden="true"
                      />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        Two-factor authentication
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Send a tap-to-copy OTP verification code through
                        Telegram when signing in.
                      </p>
                    </div>
                  </div>
                  <ProfileSwitch
                    checked={form.twoFactorEnabled}
                    onChange={() =>
                      setForm((value) => ({
                        ...value,
                        twoFactorEnabled: !value.twoFactorEnabled,
                      }))
                    }
                  />
                </div>

                {/* Telegram Config */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Telegram Bot
                    <CustomSelect
                      value={form.telegramBotId}
                      onChange={(telegramBotId) =>
                        setForm((value) => ({
                          ...value,
                          telegramBotId,
                          ...(!telegramBotId
                            ? { twoFactorEnabled: false, telegramChatId: "" }
                            : {}),
                        }))
                      }
                      options={[
                        { value: "", label: "No Telegram Bot" },
                        ...bots.map((bot) => ({
                          value: bot._id,
                          label: bot.name,
                        })),
                      ]}
                      placeholder="Select Telegram Bot"
                      className="mt-1.5 font-normal normal-case tracking-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Telegram ID {form.twoFactorEnabled ? "*" : ""}
                    <div className="relative mt-1.5">
                      <FaTelegramPlane
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        value={form.telegramChatId}
                        onChange={(event) =>
                          setForm((value) => ({
                            ...value,
                            telegramChatId: event.target.value,
                          }))
                        }
                        inputMode="numeric"
                        pattern="-?[0-9]{1,20}"
                        maxLength="20"
                        required={form.twoFactorEnabled}
                        placeholder="Telegram chat ID"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                      />
                    </div>
                  </label>
                </div>
              </section>

              {/* Current Password Verification & Save */}
              <section className="profile-section-card profile-enter profile-enter-delay-3 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 to-orange-50/60 p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-[220px] flex-1">
                    <label className="block text-xs font-bold uppercase tracking-wide text-amber-900">
                      Current Password <span className="text-rose-600">*</span>
                      <div className="relative mt-1.5">
                        <FaShieldAlt
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-amber-600"
                          aria-hidden="true"
                        />
                        <input
                          type={showCurrentPassword ? "text" : "password"}
                          value={form.currentPassword}
                          onChange={(event) =>
                            setForm((value) => ({
                              ...value,
                              currentPassword: event.target.value,
                            }))
                          }
                          autoComplete="current-password"
                          maxLength="128"
                          required
                          placeholder="Confirm current password"
                          className="w-full rounded-xl border border-amber-200 bg-white py-2.5 pl-9 pr-9 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowCurrentPassword((visible) => !visible)
                          }
                          aria-label={
                            showCurrentPassword
                              ? "Hide current password"
                              : "Show current password"
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showCurrentPassword ? (
                            <FaEyeSlash aria-hidden="true" />
                          ) : (
                            <FaEye aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </label>
                    <br />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="profile-save-btn inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-950/25 transition hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:translate-y-0 disabled:opacity-55"
                  >
                    {saving ? (
                      <>
                        <FaSpinner
                          className="animate-spin"
                          aria-hidden="true"
                        />
                        <span>Saving…</span>
                      </>
                    ) : (
                      <>
                        <FaSave aria-hidden="true" />
                        <span>Save Profile</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            </form>
          </div>
        </div>
      </div>

      <OrganizationPhotoViewer
        preview={photoPreview}
        onClose={() => setPhotoPreview(null)}
      />
    </main>
  );
}
