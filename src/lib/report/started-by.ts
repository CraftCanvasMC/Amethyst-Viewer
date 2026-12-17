export function headName(startedBy: string): string {
    return startedBy === "Server" ? "CONSOLE" : startedBy;
}

export function sourceLabel(startedBy: string): string {
    return startedBy === "Server" ? "Console" : startedBy;
}
