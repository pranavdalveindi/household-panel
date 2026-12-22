import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function LoadingRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Stands in for a single number inside a card that is already on screen. */
export function ValueSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("my-1 h-6 w-16", className)} />;
}

export function TableSkeleton({
  rows = 8,
  columns = 6,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <LoadingRegion label="Loading table" className={cn("overflow-hidden", className)}>
      <div className="flex gap-4 border-b bg-muted/40 px-4 py-3.5">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 border-b px-4 py-3.5 last:border-0">
          {Array.from({ length: columns }, (_, c) => (
            <div key={c} className="flex-1">
              <Skeleton className={cn("h-4", (r + c) % 3 === 0 ? "w-3/5" : "w-4/5")} />
            </div>
          ))}
        </div>
      ))}
    </LoadingRegion>
  );
}

const BAR_HEIGHTS = ["55%", "80%", "40%", "95%", "65%", "75%", "50%", "85%", "60%", "70%"];

export function ChartSkeleton({ className }: { className?: string }) {
  return (
    <LoadingRegion
      label="Loading chart"
      className={cn("flex h-56 w-full items-end gap-3 border-b px-2", className)}
    >
      {BAR_HEIGHTS.map((height, i) => (
        <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height }} />
      ))}
    </LoadingRegion>
  );
}

export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <LoadingRegion label="Loading list" className={cn("space-y-4", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-20" />
          </div>
          <Skeleton className="h-1.5 w-full" />
        </div>
      ))}
    </LoadingRegion>
  );
}

function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardContent className="space-y-3">
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-2.5 w-4/5" />
      </CardContent>
    </Card>
  );
}

function ChartCardSkeleton() {
  return (
    <Card>
      <CardHeader className="space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-64 max-w-full" />
      </CardHeader>
      <CardContent>
        <ChartSkeleton className="h-64" />
      </CardContent>
    </Card>
  );
}

function TableCardSkeleton({ columns }: { columns?: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-4 w-48" />
      </CardHeader>
      <CardContent className="p-0">
        <TableSkeleton columns={columns} />
      </CardContent>
    </Card>
  );
}

/** Panel Management content below the page heading. */
export function PanelSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCardSkeleton />
        <ChartCardSkeleton />
      </div>
      <TableCardSkeleton columns={7} />
    </div>
  );
}

/** Demographics content below the page heading. */
export function DemographicsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <StatCardSkeleton key={i} className="w-[155px] shrink-0 sm:w-[170px] xl:w-[180px]" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCardSkeleton />
        <ChartCardSkeleton />
      </div>
      <TableCardSkeleton columns={6} />
    </div>
  );
}

/** Label + input pairs, for a household record or questionnaire form. */
export function FormSkeleton({ fields = 12 }: { fields?: number }) {
  return (
    <LoadingRegion label="Loading form">
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-48" />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}
