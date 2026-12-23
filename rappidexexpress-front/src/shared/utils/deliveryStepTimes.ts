import { StatusDelivery } from "../constants/enums.constants";
import type { Report } from "../interfaces";

export function getDeliveryStepTimes(report: Report) {
  const steps = [
    { label: "Liberado", date: report.releasedAt },
    { label: "Atribuído", date: report.assignedAt || report.onCoursedAt },
    { label: "Chegou à loja", date: report.arrivedAtStoreAt },
    { label: "Coletado", date: report.collectedAt },
    { label: "Chegou ao destino", date: report.arrivedAtDestinationAt },
    { label: "Aguardando código", date: report.awaitingCodeAt },
    {
      label: "Finalizado",
      date: report.status === StatusDelivery.FINISHED ? report.finishedAt : undefined,
    },
    {
      label: "Cancelado",
      date: report.status === StatusDelivery.CANCELED ? report.canceledAt : undefined,
    },
  ];

  return steps.flatMap(({ label, date }) => {
    const time = date?.match(/^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/)?.[1];
    return time ? [{ label, time }] : [];
  });
}
