export type ProjectStatus = "active" | "paused" | "completed";

export const projectStatusLabels: Record<ProjectStatus, string> = {
  active: "进行中",
  paused: "已暂停",
  completed: "已完成",
};

export const projectStatusClasses: Record<ProjectStatus, string> = {
  active: "status-active",
  paused: "status-paused",
  completed: "status-active",
};

export function formatDate(date: Date): string {
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
