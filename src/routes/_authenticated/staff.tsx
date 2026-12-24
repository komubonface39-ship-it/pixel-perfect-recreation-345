
function Staff() {
  const {
    school,
    canManage,
    isSystemAdmin,
    schools,
    setSchoolId,
  } = useSchool();

  const qc = useQueryClient();
  const sid = school?.id;

  const grant = useServerFn(grantSchoolRole);
  const list = useServerFn(listSchoolStaff);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("teacher");
  const [busy, setBusy] = useState(false);

  const { data: staff = [] } = useQuery({
    queryKey: ["staff", sid],
    enabled: !!sid && (canManage || isSystemAdmin),
    queryFn: () => list({ data: { schoolId: sid! } }),
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();

    if (!sid) {
      toast.error("Please select a school first.");
      return;
    }

    setBusy(true);

    try {
      await grant({
        data: {
          email,
          role,
          schoolId: sid,
        },
      });

      toast.success("Access granted successfully.");
      setEmail("");
      qc.invalidateQueries({ queryKey: ["staff", sid] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to revoke this person's access to this school?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("user_roles")
      .delete()
      .eq("id", id)
      .eq("school_id", sid!);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("School access revoked.");
    qc.invalidateQueries({ queryKey: ["staff", sid] });
  }

  if (!school) {
    return <EmptyState>Choose or register a school first.</EmptyState>;
  }

  if (!canManage && !isSystemAdmin) {
    return (
      <EmptyState>
        Only school administrators and headteachers can manage staff access.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader
        title="Staff Access"
        subtitle="Give people roles at the selected school. They must sign up first."
      />

      <form
        onSubmit={add}
        className="mb-6 flex flex-wrap gap-3 rounded-xl border bg-card p-4"
      >
        {isSystemAdmin && (
          <Select
            value={sid ?? ""}
            onValueChange={setSchoolId}
          >
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Select school" />
            </SelectTrigger>

            <SelectContent>
              {schools.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Input
          type="email"
          required
          placeholder="person@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-64"
        />

        <Select
          value={role}
          onValueChange={(v) => setRole(v as AppRole)}
        >
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {GRANTABLE.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button type="submit" disabled={busy || !sid}>
          {busy ? "Granting..." : "Grant access"}
        </Button>
      </form>

      <div className="mb-4">
        <h3 className="font-semibold">
          Staff at {school.name}
        </h3>
      </div>

      {staff.length === 0 ? (
        <EmptyState>
          No one has access to this school yet.
        </EmptyState>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {staff.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {s.email}
                </p>

                <p className="text-sm text-muted-foreground">
                  {ROLE_LABELS[s.role]}
                </p>
              </div>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Revoke access"
                onClick={() => revoke(s.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
