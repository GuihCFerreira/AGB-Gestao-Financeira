"use client";

import { Button } from "@/app/_components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/_components/ui/dialog";
import { BotIcon, Loader2Icon } from "lucide-react";
import { generateAiReport } from "@/app/_actions/ai-report";
import {
  AI_REPORT_RETRIES,
  AI_REPORTS_PER_CYCLE,
  type AiReport,
  type AiReportQuota,
  formatDateTime,
  formatReferenceMonth,
  getReportWaitMessage,
  type Period,
} from "@agb-finance/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Markdown from "react-markdown";
import { toast } from "sonner";

interface AiReportButtonProps {
  period: Period;
  quota: AiReportQuota;
}

const getQuotaMessage = ({ remaining, renewsAt, retryAt }: AiReportQuota) => {
  if (retryAt && remaining > 0) return getReportWaitMessage(retryAt);
  if (!renewsAt) {
    return `Você pode gerar 1 relatório por dia. Se não gostar, pode pedir mais ${AI_REPORT_RETRIES}.`;
  }
  const renewal = formatDateTime(renewsAt);
  return remaining > 0
    ? `Não gostou do relatório? Você pode pedir mais ${remaining}. Depois, só a partir de ${renewal}.`
    : `Você já gerou os ${AI_REPORTS_PER_CYCLE} relatórios disponíveis. O próximo libera em ${renewal}.`;
};

const AiReportButton = ({ period, quota }: AiReportButtonProps) => {
  const { refresh } = useRouter();
  const [generatedReport, setGeneratedReport] = useState<AiReport | null>(null);
  // Com a cota esgotada, vale o último salvo, mesmo que de outro aparelho.
  const report = quota.lastReport ?? generatedReport;
  const [reportIsLoading, setReportIsLoading] = useState(false);

  const handleGenerateReportClick = async () => {
    try {
      setReportIsLoading(true);
      const result = await generateAiReport(period);
      if ("error" in result) {
        toast.error(result.error);
        return;
      }
      setGeneratedReport(result);
    } catch (error) {
      console.error(error);
      toast.error("Não foi possível gerar o relatório. Tente novamente.");
    } finally {
      setReportIsLoading(false);
    }
  };

  return (
    // A cota pode ter mudado com a página aberta, então busca de novo ao abrir.
    <Dialog onOpenChange={(isOpen) => isOpen && refresh()}>
      <DialogTrigger asChild>
        <Button variant="ghost">
          Relatório de IA
          <BotIcon />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Relatório de IA</DialogTitle>
          <DialogDescription>
            Use inteligência artificial para gerar um relatório com insights
            sobre suas finanças.
          </DialogDescription>
        </DialogHeader>
        {report && (
          <p className="text-muted-foreground text-sm">
            Relatório de {formatReferenceMonth(report.referenceMonth)}, gerado
            em {formatDateTime(report.createdAt)}.
          </p>
        )}
        <div className="prose prose-blockquote:text-white prose-h3:text-white prose-h4:text-white prose-strong:text-white max-h-[50dvh] overflow-y-auto text-white sm:max-h-[450px]">
          <Markdown>{report?.report}</Markdown>
        </div>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {getQuotaMessage(quota)}
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancelar</Button>
          </DialogClose>
          <Button
            onClick={handleGenerateReportClick}
            disabled={
              reportIsLoading || quota.remaining === 0 || quota.retryAt !== null
            }
          >
            {reportIsLoading && <Loader2Icon className="animate-spin" />}
            {quota.renewsAt ? "Gerar outro relatório" : "Gerar relatório"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AiReportButton;
