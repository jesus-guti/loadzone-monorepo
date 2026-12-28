"use client";

import { ArrowDownIcon } from "@phosphor-icons/react/dist/ssr/ArrowDown";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/ssr/ArrowUp";
import { CopyIcon } from "@phosphor-icons/react/dist/ssr/Copy";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr/Trash";
import {
  CHECK_IN_FORMS,
  type CheckInFormKey,
  METRIC_CATALOG,
  METRIC_KEYS,
  type MetricKey,
  metricItem,
  newCustomQuestionKey,
  PRESET_LABELS,
  type PresetCode,
  presetDraft,
  type QuestionnaireDraft,
  type QuestionnaireItemDraft,
  type QuestionType,
  type ScalePresentation,
  type SelectOption,
  scaleValues,
  summarizeDraftChanges,
  usesColorFaces,
  validateQuestionnaireDraft,
} from "@repo/database/check-in-questionnaire";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/design-system/components/alert-dialog";
import { Badge } from "@repo/design-system/components/badge";
import { Button } from "@repo/design-system/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/design-system/components/dialog";
import { Input } from "@repo/design-system/components/input";
import { Label } from "@repo/design-system/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { toast } from "@repo/design-system/components/sonner";
import { Switch } from "@repo/design-system/components/switch";
import { Textarea } from "@repo/design-system/components/textarea";
import { cn } from "@repo/design-system/lib/utils";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { publishCheckInQuestionnaire } from "../actions/check-in-questionnaire-actions";
import { QuestionnairePhonePreview } from "./questionnaire-phone-preview";

export type VersionHistoryRow = {
  readonly id: string;
  readonly number: number;
  readonly publishedAt: string;
  readonly isLive: boolean;
  readonly preCount: number;
  readonly postCount: number;
  readonly entryCount: number;
};

type QuestionnaireBuilderProperties = {
  readonly liveDraft: QuestionnaireDraft;
  readonly liveNumber: number;
  readonly versions: readonly VersionHistoryRow[];
};

const FORM_LABELS: Record<CheckInFormKey, string> = {
  PRE: "Antes de la sesión",
  POST: "Después de la sesión",
};

const OTHER_FORM: Record<CheckInFormKey, CheckInFormKey> = {
  PRE: "POST",
  POST: "PRE",
};

const CUSTOM_TYPES: ReadonlyArray<{
  value: QuestionType;
  label: string;
  hint: string;
}> = [
  { value: "SCALE", label: "Escala", hint: "De 2 a 11 valores (1–5, 0–10…)" },
  {
    value: "SINGLE_SELECT",
    label: "Opción única",
    hint: "El jugador elige una opción",
  },
  { value: "BOOLEAN", label: "Sí / No", hint: "Respuesta rápida" },
  { value: "NUMBER", label: "Número", hint: "Minutos, kilos, horas…" },
  { value: "TEXT", label: "Texto libre", hint: "Comentario corto" },
];

const PRESENTATION_LABELS = {
  digits: "Números",
  icons: "Iconos",
  letters: "Letras",
} as const;

const ICON_LABELS = {
  star: "Estrellas",
  heart: "Corazones",
  bolt: "Rayos",
  smile: "Caras",
  colorFaces: "Escala de color",
} as const;

const COLOR_FACE_LABELS = [
  "Muy insatisfecho",
  "Insatisfecho",
  "Neutral",
  "Satisfecho",
  "Muy satisfecho",
] as const;

function describeItem(item: QuestionnaireItemDraft): string {
  switch (item.type) {
    case "SCALE": {
      const base = `Escala ${item.min ?? "?"}–${item.max ?? "?"}`;
      const kind = item.presentation?.kind;
      return kind && kind !== "digits"
        ? `${base} · ${PRESENTATION_LABELS[kind].toLowerCase()}`
        : base;
    }
    case "NUMBER":
      return item.min != null || item.max != null
        ? `Número ${item.min ?? ""}–${item.max ?? ""}`
        : "Número";
    case "SINGLE_SELECT":
      return `${item.options?.length ?? 0} opciones`;
    case "BOOLEAN":
      return "Sí / No";
    default:
      return "Texto libre";
  }
}

function emptyCustom(type: QuestionType = "SCALE"): QuestionnaireItemDraft {
  return {
    questionKey: newCustomQuestionKey(),
    metricKey: null,
    type,
    label: "",
    helpText: null,
    required: true,
    min: type === "SCALE" ? 1 : null,
    max: type === "SCALE" ? 5 : null,
    step: type === "SCALE" ? 1 : null,
    options:
      type === "SINGLE_SELECT"
        ? [
            { value: "op1", label: "" },
            { value: "op2", label: "" },
          ]
        : null,
    presentation: type === "SCALE" ? { kind: "digits" } : null,
  };
}

function withType(
  item: QuestionnaireItemDraft,
  type: QuestionType
): QuestionnaireItemDraft {
  const fresh = emptyCustom(type);
  return {
    ...fresh,
    questionKey: item.questionKey,
    label: item.label,
    helpText: item.helpText,
    required: item.required,
  };
}

/**
 * Entering the colour-face scale prefills its five labels; leaving it drops
 * them, so no other presentation inherits captions the staff cannot edit.
 */
function withPresentation(
  item: QuestionnaireItemDraft,
  presentation: ScalePresentation
): QuestionnaireItemDraft {
  const wasColorFaces = usesColorFaces(item.presentation);
  const isColorFaces = usesColorFaces(presentation);
  if (wasColorFaces === isColorFaces) {
    return { ...item, presentation };
  }
  if (!isColorFaces) {
    return { ...item, presentation, options: null };
  }
  const values = scaleValues(item.min, item.max);
  const prefill =
    values?.length === COLOR_FACE_LABELS.length
      ? values.map((value, index) => ({
          value: String(value),
          label: COLOR_FACE_LABELS[index],
        }))
      : null;
  return { ...item, presentation, options: item.options ?? prefill };
}

function ValueLabelsEditor({
  item,
  onChange,
}: {
  readonly item: QuestionnaireItemDraft;
  readonly onChange: (item: QuestionnaireItemDraft) => void;
}) {
  const values = scaleValues(item.min, item.max);
  if (!values) {
    return null;
  }
  const options = item.options ?? [];
  return (
    <div className="space-y-2">
      <Label>Texto por valor</Label>
      {values.map((value) => {
        const key = String(value);
        return (
          <div className="flex items-center gap-2" key={key}>
            <span className="w-6 shrink-0 text-right text-sm text-text-secondary tabular-nums">
              {key}
            </span>
            <Input
              aria-label={`Texto del valor ${key}`}
              maxLength={30}
              onChange={(event) =>
                onChange({
                  ...item,
                  options: [
                    ...options.filter((option) => option.value !== key),
                    { value: key, label: event.target.value },
                  ],
                })
              }
              value={
                options.find((option) => option.value === key)?.label ?? ""
              }
            />
          </div>
        );
      })}
    </div>
  );
}

/** `index` null appends. */
function placeItem(
  items: readonly QuestionnaireItemDraft[],
  index: number | null,
  item: QuestionnaireItemDraft
): QuestionnaireItemDraft[] {
  const next = [...items];
  next[index ?? next.length] = item;
  return next;
}

type EditorState = {
  form: CheckInFormKey;
  index: number | null;
  mode: "metric" | "custom";
  item: QuestionnaireItemDraft;
};

function MetricPicker({
  form,
  draft,
  onPick,
  onPreview,
}: {
  readonly form: CheckInFormKey;
  readonly draft: QuestionnaireDraft;
  readonly onPick: (key: MetricKey) => void;
  readonly onPreview: (key: MetricKey) => void;
}) {
  const used = new Set(draft[form].map((item) => item.metricKey));
  return (
    <div className="grid gap-2">
      {METRIC_KEYS.map((key) => {
        const metric = METRIC_CATALOG[key];
        const taken = used.has(key);
        const showElsewhereNote =
          !taken &&
          draft[OTHER_FORM[form]].some((item) => item.metricKey === key);
        return (
          <button
            className={cn(
              "flex items-start justify-between gap-3 rounded-lg border border-border-secondary px-3 py-2.5 text-left transition-colors",
              taken ? "cursor-not-allowed opacity-50" : "hover:bg-bg-secondary"
            )}
            disabled={taken}
            key={key}
            onClick={() => onPick(key)}
            onFocus={() => onPreview(key)}
            onMouseEnter={() => onPreview(key)}
            type="button"
          >
            <span className="min-w-0">
              <span className="block font-medium text-sm text-text-primary">
                {metric.label}
              </span>
              <span className="block text-text-secondary text-xs">
                {metric.description}
              </span>
              {showElsewhereNote ? (
                <span className="mt-1 block text-text-tertiary text-xs">
                  Ya está en el otro formulario: se guardarán las dos respuestas
                  y la carga usa la de{" "}
                  {metric.defaultForm === "PRE" ? "antes" : "después"} de la
                  sesión.
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-text-tertiary text-xs">
              {taken ? "Añadida" : `${metric.min}–${metric.max}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function relabelOption(
  options: readonly SelectOption[],
  index: number,
  label: string
): SelectOption[] {
  return options.map((option, position) =>
    position === index ? { ...option, label } : option
  );
}

/** Empty or non-numeric input clears the value. */
function parseNumberInput(raw: string): number | null {
  if (raw === "") {
    return null;
  }
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

function OptionsEditor({
  item,
  onChange,
}: {
  readonly item: QuestionnaireItemDraft;
  readonly onChange: (item: QuestionnaireItemDraft) => void;
}) {
  const options = item.options ?? [];
  return (
    <div className="space-y-2">
      <Label>Opciones</Label>
      {options.map((option, index) => (
        <div className="flex items-center gap-2" key={option.value}>
          <Input
            aria-label={`Opción ${index + 1}`}
            onChange={(event) => {
              onChange({
                ...item,
                options: relabelOption(options, index, event.target.value),
              });
            }}
            placeholder={`Opción ${index + 1}`}
            value={option.label}
          />
          <Button
            aria-label="Quitar opción"
            disabled={options.length <= 2}
            onClick={() =>
              onChange({
                ...item,
                options: options.filter((_, position) => position !== index),
              })
            }
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <TrashIcon />
          </Button>
        </div>
      ))}
      <Button
        disabled={options.length >= 12}
        onClick={() => {
          const used = new Set(options.map((option) => option.value));
          let counter = options.length + 1;
          while (used.has(`op${counter}`)) {
            counter += 1;
          }
          onChange({
            ...item,
            options: [...options, { value: `op${counter}`, label: "" }],
          });
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        <PlusIcon /> Añadir opción
      </Button>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number | null | undefined;
  readonly onChange: (value: number | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        onChange={(event) => {
          onChange(parseNumberInput(event.target.value));
        }}
        type="number"
        value={value == null ? "" : String(value)}
      />
    </div>
  );
}

function CustomEditor({
  item,
  onChange,
}: {
  readonly item: QuestionnaireItemDraft;
  readonly onChange: (item: QuestionnaireItemDraft) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="question-label">Pregunta</Label>
        <Input
          autoFocus
          id="question-label"
          maxLength={140}
          onChange={(event) => onChange({ ...item, label: event.target.value })}
          placeholder="¿Cómo de motivado llegas hoy?"
          value={item.label}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="question-help">Ayuda (opcional)</Label>
        <Textarea
          id="question-help"
          maxLength={280}
          onChange={(event) =>
            onChange({ ...item, helpText: event.target.value })
          }
          placeholder="Texto corto bajo la pregunta"
          rows={2}
          value={item.helpText ?? ""}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Tipo de respuesta</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CUSTOM_TYPES.map((type) => (
            <button
              aria-pressed={item.type === type.value}
              className={cn(
                "rounded-lg border px-3 py-2 text-left transition-colors",
                item.type === type.value
                  ? "border-brand bg-brand/10"
                  : "border-border-secondary hover:bg-bg-secondary"
              )}
              key={type.value}
              onClick={() => {
                if (item.type !== type.value) {
                  onChange(withType(item, type.value));
                }
              }}
              type="button"
            >
              <span className="block font-medium text-sm text-text-primary">
                {type.label}
              </span>
              <span className="block text-text-secondary text-xs">
                {type.hint}
              </span>
            </button>
          ))}
        </div>
      </div>

      {item.type === "SCALE" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              id="scale-min"
              label="Desde"
              onChange={(min) => onChange({ ...item, min })}
              value={item.min}
            />
            <NumberField
              id="scale-max"
              label="Hasta"
              onChange={(max) => onChange({ ...item, max })}
              value={item.max}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Se muestra con</Label>
              <Select
                items={Object.entries(PRESENTATION_LABELS).map(
                  ([value, label]) => ({
                    value,
                    label,
                  })
                )}
                onValueChange={(next) =>
                  onChange(
                    withPresentation(item, {
                      ...(item.presentation ?? { kind: "digits" }),
                      kind: (next ??
                        "digits") as keyof typeof PRESENTATION_LABELS,
                    })
                  )
                }
                value={item.presentation?.kind ?? "digits"}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRESENTATION_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {item.presentation?.kind === "icons" ? (
              <div className="space-y-1.5">
                <Label>Icono</Label>
                <Select
                  items={Object.entries(ICON_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                  onValueChange={(next) =>
                    onChange(
                      withPresentation(item, {
                        kind: "icons",
                        ...item.presentation,
                        icon: (next ?? "star") as keyof typeof ICON_LABELS,
                      })
                    )
                  }
                  value={item.presentation.icon ?? "star"}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ICON_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>
          {usesColorFaces(item.presentation) ? (
            <ValueLabelsEditor item={item} onChange={onChange} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="scale-low">Etiqueta inicio</Label>
                <Input
                  id="scale-low"
                  maxLength={40}
                  onChange={(event) =>
                    onChange({
                      ...item,
                      presentation: {
                        kind: "digits",
                        ...item.presentation,
                        lowLabel: event.target.value,
                      },
                    })
                  }
                  placeholder="Nada"
                  value={item.presentation?.lowLabel ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="scale-high">Etiqueta final</Label>
                <Input
                  id="scale-high"
                  maxLength={40}
                  onChange={(event) =>
                    onChange({
                      ...item,
                      presentation: {
                        kind: "digits",
                        ...item.presentation,
                        highLabel: event.target.value,
                      },
                    })
                  }
                  placeholder="Mucho"
                  value={item.presentation?.highLabel ?? ""}
                />
              </div>
            </div>
          )}
        </div>
      ) : null}

      {item.type === "NUMBER" ? (
        <div className="grid grid-cols-3 gap-3">
          <NumberField
            id="number-min"
            label="Mínimo"
            onChange={(min) => onChange({ ...item, min })}
            value={item.min}
          />
          <NumberField
            id="number-max"
            label="Máximo"
            onChange={(max) => onChange({ ...item, max })}
            value={item.max}
          />
          <NumberField
            id="number-step"
            label="Paso"
            onChange={(step) => onChange({ ...item, step })}
            value={item.step}
          />
        </div>
      ) : null}

      {item.type === "SINGLE_SELECT" ? (
        <OptionsEditor item={item} onChange={onChange} />
      ) : null}
    </div>
  );
}

function QuestionEditorDialog({
  state,
  draft,
  onClose,
  onSave,
}: {
  readonly state: EditorState | null;
  readonly draft: QuestionnaireDraft;
  readonly onClose: () => void;
  readonly onSave: (state: EditorState) => void;
}) {
  const [current, setCurrent] = useState<EditorState | null>(state);
  const [lastState, setLastState] = useState<EditorState | null>(state);
  const [previewKey, setPreviewKey] = useState<MetricKey | null>(null);
  if (state !== lastState) {
    setLastState(state);
    setCurrent(state);
    setPreviewKey(null);
  }
  if (!current) {
    return null;
  }
  const isNew = current.index === null;
  const issues =
    current.mode === "custom"
      ? validateQuestionnaireDraft({ PRE: [current.item], POST: [] }).map(
          (issue) => issue.message
        )
      : [];
  const metric = current.item.metricKey
    ? METRIC_CATALOG[current.item.metricKey]
    : null;
  const isPickingMetric = isNew && current.mode === "metric";
  const pickedItem = previewKey ? metricItem(previewKey) : null;
  const previewed = isPickingMetric ? pickedItem : current.item;
  const previewStep = current.index ?? draft[current.form].length;
  const previewItems = previewed
    ? placeItem(draft[current.form], current.index, previewed)
    : [];

  return (
    <Dialog
      onOpenChange={(open) => (open ? null : onClose())}
      open={state !== null}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg lg:max-w-[880px]">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
          <div>
            <DialogHeader>
              <DialogTitle>
                {isNew ? "Añadir pregunta" : "Editar pregunta"} ·{" "}
                {FORM_LABELS[current.form].toLowerCase()}
              </DialogTitle>
              <DialogDescription>
                {current.mode === "metric"
                  ? "Las métricas LoadZone alimentan carga, alertas y gráficas. Su escala no se puede cambiar."
                  : "Las preguntas personalizadas se guardan y se exportan en CSV. No entran en carga ni alertas."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 p-4 pt-0">
              {isNew ? (
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-bg-secondary p-1">
                  {(["custom", "metric"] as const).map((mode) => (
                    <button
                      aria-pressed={current.mode === mode}
                      className={cn(
                        "rounded-md px-3 py-1.5 font-medium text-sm transition-colors",
                        current.mode === mode
                          ? "bg-bg-primary text-text-primary shadow-sm"
                          : "text-text-secondary"
                      )}
                      key={mode}
                      onClick={() =>
                        setCurrent({
                          ...current,
                          mode,
                          item:
                            mode === "custom" ? emptyCustom() : current.item,
                        })
                      }
                      type="button"
                    >
                      {mode === "custom"
                        ? "Pregunta personalizada"
                        : "Métrica LoadZone"}
                    </button>
                  ))}
                </div>
              ) : null}

              {isPickingMetric ? (
                <MetricPicker
                  draft={draft}
                  form={current.form}
                  onPick={(key) =>
                    onSave({ ...current, item: metricItem(key) })
                  }
                  onPreview={setPreviewKey}
                />
              ) : null}

              {current.mode === "metric" && !isNew && metric ? (
                <div className="space-y-1.5">
                  <Label htmlFor="metric-label">Texto que ve el jugador</Label>
                  <Input
                    id="metric-label"
                    maxLength={140}
                    onChange={(event) =>
                      setCurrent({
                        ...current,
                        item: { ...current.item, label: event.target.value },
                      })
                    }
                    value={current.item.label}
                  />
                  <p className="text-text-secondary text-xs">
                    {metric.description} Escala fija {metric.min}–{metric.max}.
                  </p>
                </div>
              ) : null}

              {current.mode === "custom" ? (
                <CustomEditor
                  item={current.item}
                  onChange={(item) => setCurrent({ ...current, item })}
                />
              ) : null}

              {current.mode === "custom" || !isNew ? (
                <div className="flex items-center justify-between rounded-lg border border-border-secondary px-3 py-2.5">
                  <div>
                    <p className="font-medium text-sm text-text-primary">
                      Obligatoria
                    </p>
                    <p className="text-text-secondary text-xs">
                      Si no, el jugador puede saltarla.
                    </p>
                  </div>
                  <Switch
                    checked={current.item.required}
                    onCheckedChange={(required) =>
                      setCurrent({
                        ...current,
                        item: { ...current.item, required },
                      })
                    }
                  />
                </div>
              ) : null}

              {issues.length > 0 && current.item.label.trim().length > 0 ? (
                <p className="text-danger text-sm">{issues[0]}</p>
              ) : null}
            </div>
            {current.mode === "custom" || !isNew ? (
              <DialogFooter>
                <Button onClick={onClose} type="button" variant="ghost">
                  Cancelar
                </Button>
                <Button
                  disabled={issues.length > 0}
                  onClick={() => onSave(current)}
                  type="button"
                >
                  {isNew ? "Añadir" : "Guardar"}
                </Button>
              </DialogFooter>
            ) : null}
          </div>
          <div className="flex justify-center p-4 lg:sticky lg:top-0 lg:pt-10">
            <QuestionnairePhonePreview
              form={current.form}
              initialStep={previewStep}
              items={previewItems}
              placeholder="Elige una métrica para ver cómo queda."
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ItemRow({
  item,
  index,
  count,
  otherFormHasIt,
  onMove,
  onEdit,
  onCopy,
  onRemove,
}: {
  readonly item: QuestionnaireItemDraft;
  readonly index: number;
  readonly count: number;
  readonly otherFormHasIt: boolean;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onEdit: () => void;
  readonly onCopy: () => void;
  readonly onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-3 border-border-secondary border-t py-3 first:border-t-0">
      <div className="flex flex-col">
        <Button
          aria-label="Subir"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <ArrowUpIcon />
        </Button>
        <Button
          aria-label="Bajar"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          size="icon-xs"
          type="button"
          variant="ghost"
        >
          <ArrowDownIcon />
        </Button>
      </div>
      <button
        className="min-w-0 flex-1 text-left"
        onClick={onEdit}
        type="button"
      >
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-sm text-text-primary">
            {item.label}
          </span>
          {item.required ? null : (
            <span className="shrink-0 text-text-tertiary text-xs">
              Opcional
            </span>
          )}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {item.metricKey ? (
            <Badge className="bg-brand/15 text-brand" variant="secondary">
              Métrica
            </Badge>
          ) : (
            <Badge variant="outline">Personalizada</Badge>
          )}
          <span className="text-text-secondary text-xs">
            {describeItem(item)}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <Button
          aria-label="Editar"
          onClick={onEdit}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <PencilSimpleIcon />
        </Button>
        <Button
          aria-label="Copiar al otro formulario"
          disabled={otherFormHasIt}
          onClick={onCopy}
          size="icon-sm"
          title={
            otherFormHasIt
              ? "Ya está en el otro formulario"
              : "Copiar al otro formulario"
          }
          type="button"
          variant="ghost"
        >
          <CopyIcon />
        </Button>
        <Button
          aria-label="Quitar"
          onClick={onRemove}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <TrashIcon />
        </Button>
      </div>
    </li>
  );
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

/**
 * Staff editor for the Team's Check-in Questionnaire. Edits live in memory only
 * (no draft entity): publishing creates a new immutable Version; leaving discards.
 */
export function QuestionnaireBuilder({
  liveDraft,
  liveNumber,
  versions,
}: QuestionnaireBuilderProperties) {
  const router = useRouter();
  const [draft, setDraft] = useState<QuestionnaireDraft>(liveDraft);
  const [presetCode, setPresetCode] = useState<PresetCode | null>(null);
  const [activeForm, setActiveForm] = useState<CheckInFormKey>("PRE");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [pendingPreset, setPendingPreset] = useState<PresetCode | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [isPublishing, startPublish] = useTransition();

  const issues = useMemo(() => validateQuestionnaireDraft(draft), [draft]);
  const changes = useMemo(
    () => summarizeDraftChanges(liveDraft, draft),
    [liveDraft, draft]
  );
  const items = draft[activeForm];

  function updateForm(form: CheckInFormKey, next: QuestionnaireItemDraft[]) {
    setDraft((previous) => ({ ...previous, [form]: next }));
  }

  function move(index: number, delta: -1 | 1) {
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(index + delta, 0, moved);
    updateForm(activeForm, next);
  }

  function copyToOther(item: QuestionnaireItemDraft) {
    const other = OTHER_FORM[activeForm];
    if (
      draft[other].some(
        (candidate) => candidate.questionKey === item.questionKey
      )
    ) {
      return;
    }
    updateForm(other, [...draft[other], { ...item }]);
    toast.success(`Copiada a «${FORM_LABELS[other].toLowerCase()}»`);
  }

  function saveEditor(state: EditorState) {
    updateForm(
      state.form,
      placeItem(draft[state.form], state.index, state.item)
    );
    setEditor(null);
  }

  function publish() {
    startPublish(async () => {
      const result = await publishCheckInQuestionnaire({ draft, presetCode });
      if (result.success) {
        toast.success(`Versión ${result.versionNumber} publicada`);
        setPublishOpen(false);
        setPresetCode(null);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  const nextNumber = (versions[0]?.number ?? liveNumber) + 1;

  return (
    <div className="relative xl:min-h-[660px] xl:pr-[345px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-text-secondary">
            <span className="font-medium text-text-primary">
              Versión {liveNumber}
            </span>{" "}
            en uso. Los cambios no se aplican hasta que publiques.
          </p>
          <div className="flex items-center gap-1">
            <span className="text-text-tertiary text-xs">Plantilla:</span>
            {(Object.keys(PRESET_LABELS) as PresetCode[]).map((code) => (
              <Button
                key={code}
                onClick={() => setPendingPreset(code)}
                size="xs"
                type="button"
                variant="outline"
              >
                {code === "long" ? "Completa" : "Corta"}
              </Button>
            ))}
          </div>
        </div>

        <div
          className="grid grid-cols-2 gap-1 rounded-lg bg-bg-secondary p-1"
          role="tablist"
        >
          {CHECK_IN_FORMS.map((form) => (
            <button
              aria-selected={activeForm === form}
              className={cn(
                "rounded-md px-3 py-2 font-medium text-sm transition-colors",
                activeForm === form
                  ? "bg-bg-primary text-text-primary shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              )}
              key={form}
              onClick={() => setActiveForm(form)}
              role="tab"
              type="button"
            >
              {FORM_LABELS[form]}
              <span className="ml-1.5 text-text-tertiary text-xs">
                {draft[form].length}
              </span>
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <div className="rounded-lg border border-border-secondary border-dashed px-4 py-6 text-center">
            <p className="font-medium text-sm text-text-primary">
              Sin preguntas
            </p>
            <p className="mt-1 text-text-secondary text-xs">
              Los jugadores no tendrán que rellenar nada{" "}
              {activeForm === "PRE" ? "antes" : "después"} de la sesión.
            </p>
          </div>
        ) : (
          <ol>
            {items.map((item, index) => (
              <ItemRow
                count={items.length}
                index={index}
                item={item}
                key={`${activeForm}:${item.questionKey}`}
                onCopy={() => copyToOther(item)}
                onEdit={() =>
                  setEditor({
                    form: activeForm,
                    index,
                    mode: item.metricKey ? "metric" : "custom",
                    item,
                  })
                }
                onMove={(delta) => move(index, delta)}
                onRemove={() =>
                  updateForm(
                    activeForm,
                    items.filter((_, position) => position !== index)
                  )
                }
                otherFormHasIt={draft[OTHER_FORM[activeForm]].some(
                  (candidate) => candidate.questionKey === item.questionKey
                )}
              />
            ))}
          </ol>
        )}

        <Button
          className="w-full"
          onClick={() =>
            setEditor({
              form: activeForm,
              index: null,
              mode: "custom",
              item: emptyCustom(),
            })
          }
          type="button"
          variant="outline"
        >
          <PlusIcon /> Añadir pregunta
        </Button>

        {/* In flow below the list; a sticky right-hand column from xl. */}
        <div className="flex justify-center xl:absolute xl:inset-y-0 xl:right-0 xl:block">
          <div className="xl:sticky xl:top-24">
            <QuestionnairePhonePreview
              form={activeForm}
              items={items}
              placeholder="Sin preguntas, el jugador no verá este formulario."
            />
          </div>
        </div>

        {changes.changed ? (
          <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-xl border border-border-secondary bg-bg-primary/95 px-4 py-3 shadow-lg backdrop-blur">
            <p className="min-w-0 text-sm text-text-secondary">
              {issues.length > 0 ? (
                <span className="text-danger">{issues[0]?.message}</span>
              ) : (
                "Cambios sin publicar"
              )}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                onClick={() => {
                  setDraft(liveDraft);
                  setPresetCode(null);
                }}
                size="sm"
                type="button"
                variant="ghost"
              >
                Descartar
              </Button>
              <Button
                disabled={issues.length > 0}
                onClick={() => setPublishOpen(true)}
                size="sm"
                type="button"
              >
                Publicar versión {nextNumber}
              </Button>
            </div>
          </div>
        ) : null}

        {versions.length > 0 ? (
          <details className="group rounded-lg border border-border-secondary px-4 py-3">
            <summary className="cursor-pointer font-medium text-sm text-text-primary">
              Historial de versiones ({versions.length})
            </summary>
            <ul className="mt-2">
              {versions.map((version) => (
                <li
                  className="flex items-center justify-between border-border-secondary border-t py-2 text-sm first:border-t-0"
                  key={version.id}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-medium text-text-primary">
                      v{version.number}
                    </span>
                    {version.isLive ? (
                      <Badge
                        className="bg-brand/15 text-brand"
                        variant="secondary"
                      >
                        En uso
                      </Badge>
                    ) : null}
                    <span className="text-text-secondary">
                      {formatDate(version.publishedAt)}
                    </span>
                  </span>
                  <span className="text-text-secondary text-xs">
                    {version.preCount} antes · {version.postCount} después ·{" "}
                    {version.entryCount} check-ins
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <QuestionEditorDialog
          draft={draft}
          onClose={() => setEditor(null)}
          onSave={saveEditor}
          state={editor}
        />

        <AlertDialog
          onOpenChange={(open) => (open ? null : setPendingPreset(null))}
          open={pendingPreset !== null}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Empezar desde la plantilla{" "}
                {pendingPreset
                  ? PRESET_LABELS[pendingPreset].toLowerCase()
                  : ""}
              </AlertDialogTitle>
              <AlertDialogDescription>
                Se sustituyen las preguntas de los dos formularios en este
                borrador. Nada cambia para los jugadores hasta que publiques.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (pendingPreset) {
                    setDraft(presetDraft(pendingPreset));
                    setPresetCode(pendingPreset);
                  }
                  setPendingPreset(null);
                }}
              >
                Usar plantilla
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog onOpenChange={setPublishOpen} open={publishOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Publicar versión {nextNumber}</AlertDialogTitle>
              <AlertDialogDescription>
                Los jugadores que ya han enviado el check-in de hoy siguen con
                la versión {liveNumber}. El resto verá la nueva al abrir su
                enlace. Una versión publicada no se puede editar ni reactivar, y
                las tablas y el CSV de wellness se separan por versión.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {changes.added.length + changes.removed.length > 0 ? (
              <div className="space-y-1 px-4 text-sm">
                {changes.added.length > 0 ? (
                  <p>
                    <span className="font-medium text-text-primary">
                      Se añaden:
                    </span>{" "}
                    <span className="text-text-secondary">
                      {changes.added.join(", ")}
                    </span>
                  </p>
                ) : null}
                {changes.removed.length > 0 ? (
                  <p>
                    <span className="font-medium text-text-primary">
                      Se quitan:
                    </span>{" "}
                    <span className="text-text-secondary">
                      {changes.removed.join(", ")}
                    </span>
                  </p>
                ) : null}
              </div>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction disabled={isPublishing} onClick={publish}>
                {isPublishing ? "Publicando…" : "Publicar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
