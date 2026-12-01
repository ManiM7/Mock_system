import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  Loader2Icon,
  PlusIcon,
  SaveIcon,
  SendIcon,
  ServerIcon,
  Trash2Icon,
  WandSparklesIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { useMock, useSaveMock } from "@/api/mocks";
import { HTTP_METHODS, type Mock } from "@/api/types";
import { MethodBadge, StatusBadge, STATUS_TEXT } from "@/components/badges";
import { CodeEditor, languageFor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { KeyValueEditor } from "@/components/key-value";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Switch, Textarea } from "@/components/ui/form-controls";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn, MOCK_BASE_URL, mockUrl, samplePath, tryFormatJson } from "@/lib/utils";

import {
  defaultMockValues,
  mockSchema,
  newScenarioId,
  SCENARIO_PRESETS,
  toPayload,
  type MockFormValues,
} from "./mock-form-schema";
import { TryItDialog } from "./try-it-dialog";

export function MockEditorPage() {
  const { id } = useParams();
  const { data: mock, isLoading, isError } = useMock(id);

  if (id && isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48" />
        <Skeleton className="h-96" />
      </div>
    );
  if (id && (isError || !mock))
    return (
      <EmptyState
        icon={<ServerIcon />}
        title="Mock not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link to="/mocks">Back to mocks</Link>
          </Button>
        }
      />
    );
  return <MockEditor key={mock?.id ?? "new"} mock={mock} />;
}

function toFormValues(mock: Mock): MockFormValues {
  const { name, description, method, path, enabled, scenarios, active_scenario_id } = mock;
  return { name, description, method, path, enabled, scenarios, active_scenario_id };
}

function MockEditor({ mock }: { mock?: Mock }) {
  const navigate = useNavigate();
  const save = useSaveMock();
  const [selected, setSelected] = useState(0);
  const [tryIt, setTryIt] = useState(false);

  const form = useForm<MockFormValues>({
    resolver: zodResolver(mockSchema),
    defaultValues: mock ? toFormValues(mock) : defaultMockValues(),
  });
  const { control, register, handleSubmit, formState, setValue, reset } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "scenarios", keyName: "_key" });
  const [method, path, activeId, scenarios] = useWatch({
    control,
    name: ["method", "path", "active_scenario_id", "scenarios"],
  });

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      formState.isDirty && !save.isPending && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (selected >= fields.length) setSelected(Math.max(0, fields.length - 1));
  }, [fields.length, selected]);

  const onSubmit = handleSubmit(
    async (values) => {
      const saved = await save.mutateAsync({ id: mock?.id, data: toPayload(values) });
      if (saved) {
        reset(toFormValues(saved));
        if (!mock) navigate(`/mocks/${saved.id}`, { replace: true });
      }
    },
    (errors) => {
      const badScenario = errors.scenarios && Array.isArray(errors.scenarios)
        ? errors.scenarios.findIndex((e) => e)
        : -1;
      if (badScenario >= 0) setSelected(badScenario);
      toast.error("Please fix the highlighted fields");
    },
  );

  const addScenario = (preset = SCENARIO_PRESETS[0]) => {
    append({ id: newScenarioId(), ...preset.make() });
    setSelected(fields.length);
  };

  const removeScenario = (index: number) => {
    const removedId = scenarios[index]?.id;
    remove(index);
    if (removedId === activeId) {
      const next = scenarios.find((_, i) => i !== index);
      setValue("active_scenario_id", next?.id ?? null, { shouldDirty: true });
    }
  };

  const previewUrl = mockUrl(samplePath(toPayload({ ...form.getValues(), path: path || "/" }).path));

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        title={mock ? mock.name : "New mock API"}
        breadcrumb={
          <Link to="/mocks" className="inline-flex items-center gap-1 hover:text-foreground">
            <ArrowLeftIcon className="size-3.5" /> Mock APIs
          </Link>
        }
        actions={
          <>
            {mock && (
              <Button
                type="button"
                variant="outline"
                onClick={() => (formState.isDirty ? toast.info("Save your changes first") : setTryIt(true))}
              >
                <SendIcon />
                Send test request
              </Button>
            )}
            <Button type="submit" disabled={save.isPending || (!!mock && !formState.isDirty)}>
              {save.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
              {mock ? "Save changes" : "Create mock"}
            </Button>
          </>
        }
      />

      <div className="grid gap-6">
        {/* ------------------------------- Endpoint ------------------------------- */}
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Endpoint</h2>
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="path">Method and path</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Controller
                  control={control}
                  name="method"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="sm:w-36" aria-label="HTTP method">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HTTP_METHODS.map((m) => (
                          <SelectItem key={m} value={m}>
                            <MethodBadge method={m} />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <div className="flex flex-1 items-center rounded-md border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/40">
                  <span className="hidden border-r bg-muted/50 px-3 py-2 font-mono text-[13px] text-muted-foreground md:block">
                    {MOCK_BASE_URL}
                  </span>
                  <input
                    id="path"
                    {...register("path")}
                    placeholder="/users/:id"
                    aria-invalid={!!formState.errors.path}
                    className="h-9 flex-1 bg-transparent px-3 font-mono text-[13px] outline-none"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              </div>
              <FieldError message={formState.errors.path?.message} />
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <span>
                  Use <code className="font-mono">:name</code> for path parameters. Call it at
                </span>
                <code className="truncate font-mono text-foreground">
                  {method} {previewUrl}
                </code>
                <CopyButton text={previewUrl} label="Copy URL" />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...register("name")} placeholder={`${method} ${path || "/"}`} />
                <FieldError message={formState.errors.name?.message} />
              </div>
              <div className="flex items-end">
                <Controller
                  control={control}
                  name="enabled"
                  render={({ field }) => (
                    <Label className="h-9 cursor-pointer gap-3 font-normal">
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                      <span>
                        <span className="font-medium">{field.value ? "Enabled" : "Disabled"}</span>
                        <span className="ml-2 text-muted-foreground">
                          {field.value ? "responds to requests" : "answers 503 Service Unavailable"}
                        </span>
                      </span>
                    </Label>
                  )}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                {...register("description")}
                rows={2}
                placeholder="Optional: what this mock is for"
              />
            </div>
          </div>
        </Card>

        {/* ------------------------------ Responses ------------------------------- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold">Responses</h2>
              <p className="text-xs text-muted-foreground">
                Define success and error scenarios; the <span className="font-medium text-foreground">active</span>{" "}
                one is returned to callers.
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <PlusIcon />
                  Add response
                  <ChevronDownIcon className="opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {SCENARIO_PRESETS.map((p) => (
                  <DropdownMenuItem key={p.label} onSelect={() => addScenario(p)}>
                    {p.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="grid md:grid-cols-[240px_1fr]">
            <nav className="flex gap-1 overflow-x-auto border-b p-2 md:flex-col md:border-r md:border-b-0" aria-label="Responses">
              {fields.map((f, i) => {
                const s = scenarios[i] ?? f;
                const isActive = s.id === activeId;
                const hasError = !!formState.errors.scenarios?.[i];
                return (
                  <button
                    key={f._key}
                    type="button"
                    onClick={() => setSelected(i)}
                    className={cn(
                      "flex min-w-44 cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors md:min-w-0",
                      i === selected ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                      hasError && "ring-1 ring-destructive",
                    )}
                  >
                    <StatusBadge code={Number.isFinite(s.status_code) ? s.status_code : 0} />
                    <span className="flex-1 truncate">{s.name || "Untitled"}</span>
                    {isActive && (
                      <span className="rounded-full bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-success uppercase">
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {fields[selected] && (
              <ScenarioEditor
                key={fields[selected]._key}
                index={selected}
                control={control}
                form={form}
                isActive={scenarios[selected]?.id === activeId}
                canRemove={fields.length > 1}
                onActivate={() =>
                  setValue("active_scenario_id", scenarios[selected].id, { shouldDirty: true })
                }
                onRemove={() => removeScenario(selected)}
              />
            )}
          </div>
        </Card>
      </div>

      {mock && tryIt && <TryItDialog mock={mock} open={tryIt} onOpenChange={setTryIt} />}
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Discard unsaved changes?"
        description="You have changes to this mock that haven't been saved."
        confirmLabel="Discard"
        onConfirm={() => blocker.proceed?.()}
      />
    </form>
  );
}

const COMMON_STATUS = [200, 201, 202, 204, 301, 302, 304, 400, 401, 403, 404, 409, 422, 429, 500, 502, 503, 504];
const DELAY_PRESETS = [0, 500, 2000, 5000];

function ScenarioEditor({
  index,
  control,
  form,
  isActive,
  canRemove,
  onActivate,
  onRemove,
}: {
  index: number;
  control: Control<MockFormValues>;
  form: ReturnType<typeof useForm<MockFormValues>>;
  isActive: boolean;
  canRemove: boolean;
  onActivate: () => void;
  onRemove: () => void;
}) {
  const { register, setValue, formState } = form;
  const errors = formState.errors.scenarios?.[index];
  const headers = useWatch({ control, name: `scenarios.${index}.headers` });
  const status = useWatch({ control, name: `scenarios.${index}.status_code` });
  const contentType = headers?.find((h) => h.name.toLowerCase() === "content-type")?.value;
  const noBody = status === 204 || status === 304;

  return (
    <div className="grid gap-5 p-5">
      <div className="flex flex-wrap items-center gap-2">
        {isActive ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
            <CheckCircle2Icon className="size-4" /> Active response
          </span>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={onActivate}>
            <CircleIcon />
            Make active
          </Button>
        )}
        {canRemove && (
          <Button type="button" variant="ghost" size="sm" className="ml-auto text-destructive" onClick={onRemove}>
            <Trash2Icon />
            Remove response
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_140px_180px]">
        <div className="space-y-2">
          <Label htmlFor={`s-name-${index}`}>Response name</Label>
          <Input id={`s-name-${index}`} {...register(`scenarios.${index}.name`)} placeholder="e.g. Success" />
          <FieldError message={errors?.name?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`s-status-${index}`}>Status code</Label>
          <Input
            id={`s-status-${index}`}
            type="number"
            list="status-codes"
            className="font-mono"
            {...register(`scenarios.${index}.status_code`, { valueAsNumber: true })}
          />
          <datalist id="status-codes">
            {COMMON_STATUS.map((c) => (
              <option key={c} value={c}>
                {STATUS_TEXT[c]}
              </option>
            ))}
          </datalist>
          <FieldError message={errors?.status_code?.message} />
          {!errors?.status_code && STATUS_TEXT[status] && (
            <p className="text-xs text-muted-foreground">{STATUS_TEXT[status]}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`s-delay-${index}`}>Delay (ms)</Label>
          <Input
            id={`s-delay-${index}`}
            type="number"
            min={0}
            step={100}
            className="font-mono"
            {...register(`scenarios.${index}.delay_ms`, { valueAsNumber: true })}
          />
          <div className="flex gap-1">
            {DELAY_PRESETS.map((d) => (
              <button
                key={d}
                type="button"
                className="cursor-pointer rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setValue(`scenarios.${index}.delay_ms`, d, { shouldDirty: true, shouldValidate: true })}
              >
                {d === 0 ? "none" : d >= 1000 ? `${d / 1000}s` : `${d}ms`}
              </button>
            ))}
          </div>
          <FieldError message={errors?.delay_ms?.message} />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Response headers</Label>
        <Controller
          control={control}
          name={`scenarios.${index}.headers`}
          render={({ field }) => <KeyValueEditor value={field.value} onChange={field.onChange} />}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Response body</Label>
          <Controller
            control={control}
            name={`scenarios.${index}.body`}
            render={({ field }) => (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={!tryFormatJson(field.value)}
                onClick={() => {
                  const f = tryFormatJson(field.value);
                  if (f) field.onChange(f);
                }}
              >
                <WandSparklesIcon />
                Format JSON
              </Button>
            )}
          />
        </div>
        {noBody && (
          <p className="text-xs text-muted-foreground">Status {status} never sends a body; this body is ignored.</p>
        )}
        <Controller
          control={control}
          name={`scenarios.${index}.body`}
          render={({ field }) => (
            <CodeEditor
              value={field.value}
              onChange={field.onChange}
              language={languageFor(contentType, field.value)}
              minHeight="220px"
              maxHeight="520px"
              placeholder="Response body (JSON, text, XML, HTML…)"
            />
          )}
        />
        <p className="text-xs text-muted-foreground">
          If you don't set a Content-Type header it is detected from the body.
        </p>
      </div>
    </div>
  );
}
