import { menuFlowMapLink } from "../../shared/utils/menuFlowCard";
import { getDeliveryStepTimes } from "../../shared/utils/deliveryStepTimes";
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Modal } from "@mui/material";
import { io } from "socket.io-client";
import { ChartLineUp, MapPin, Money, WhatsappLogo } from "phosphor-react";

import { DeliveryContext } from "../../context/DeliveryContext";
import api, { SOCKET_URL } from "../../services/api";
import { City, Motoboy, Report } from "../../shared/interfaces";
import { saveAdminSelectedCity } from "../../shared/utils/adminCitySelection";
import { isDuplicateScheduledQuery, clearCompletedQuery, type PendingQuery } from "../../shared/utils/pendingQuery";
import type {
  DeliveryPerformance,
  DeliveryPerformancePeriods,
} from "../../shared/utils/deliveryPerformance";
import {
  getLinkToWhatsapp,
  messageTypes,
} from "../../shared/constants/whatsapp.constants";

import {
  AdminCitySelect,
  AdminDateInput,
  AdminFilters,
  AdminFinancialCard,
  BaseButton,
  ClosedWeekSettlementCard,
  Container,
  ContainerButtons,
  ContainerDeliveries,
  ContainerImagem,
  ContainerInfo,
  ContainerLoading,
  ContainerOrder,
  ContainerShopkeeper,
  ContainerStatus,
  Delivery,
  Flag,
  IfoodStoreBadge,
  InfoLabel,
  InfoRow,
  InfoSection,
  InfoValue,
  IfoodSodaWarning,
  Link,
  OperationalPanel,
  PerformanceCard,
  PerformanceHint,
  PerformanceMetric,
  PerformanceMetrics,
  PerformanceValue,
  SettlementDetails,
  SettlementMessage,
  DeliveryGainToast,
  OrderActions,
  OrderButton,
  SectionTitle,
  SelectContainer,
  ShopkeeperInfo,
  ShopkeeperProfileImage,
  Status,
} from "./styles";
import { Loader } from "../../components/Loader";
import { BaseModal } from "../../components/Modal";
import {
  StatusDelivery,
  UserType,
} from "../../shared/constants/enums.constants";
import {
  calculateReportsMotoboyTotal,
  formatMotoboyDeliveryGain,
  getClosedWeekSettlementDisplayMessage,
  getLastClosedRappidexWeekYmdRange,
  getMotoboyDeliveryValue,
  getRappidexWeekYmdRange,
  getTodayYmdRange,
  isClosedWeekSettlementWaitingRepasseDay,
} from "../../shared/utils/deliveryPerformance";

type DeliveryUpdateData = {
  status?: string;
  motoboyId?: string;
  observation?: string;
  destinationObservation?: string;
  destinationObservationConfirmed?: boolean;
  deliveryCode?: string;
  ifoodLocalConfirmation?: "ENTREGUE_AO_CLIENTE";
};

type DeliveryCountsDelta = {
  pending: number;
  assigned: number;
};

const moneyAmountDashboard = (value:number) => Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

type AdminFinancialCounts = {
  totalEntregas: number;
  valorAdminPorEntrega: number;
  totalValorAdmin: number;
  totalReceitaPlataforma?: number;
  totalRepasseMotoboys?: number;
  feeMode?: 'fixed' | 'neighborhood';
  pendingFeeCount?: number;
  pendingPayoutCount?: number;
  cityId?: string | null;
  cityName?: string | null;
  createdIn?: string | null;
  createdUntil?: string | null;
};

type DeliveryCardProps = {
  report: Report;
  statusFilter: string;
  permission: string | null;
  isCurrentUserMotoboy: boolean;
  selectedMotoboy: string;
  motoboys: Motoboy[];
  motoboysLoadError: string;
  isUpdating: boolean;
  onSelectMotoboy: (reportId: string, motoboyId: string) => void;
  onSave: (report: Report) => void;
  onCancel: (report: Report) => void;
  onNextStep: (report: Report) => void;
  onFinishFromIfood: (report: Report) => void;
  onDelete: (report: Report) => void;
  onDeliveryCodeChange: (reportId: string, value: string) => void;
  getButtonText: (currentStatus: string, report?: Report) => string;
  getHours: (date: string) => string;
  formatPhoneNumber: (phone: string) => string;
  getIfoodOrderNumber: (observation?: string) => string | null;
  getClientWhatsappMessage: (report: Report) => string | undefined;
  deliveryCode: string;
  previewObservation: string;
  shouldShowObservationPreview: boolean;
  canManageReleaseOrder: boolean;
  canManageAssignedDelivery: boolean;
  canFinishFromIfood: boolean;
};

const hasActiveIfoodMerchant = (source: any): boolean => {
  const legacyMerchant = String(source?.ifoodMerchantId || "").trim();

  const merchants = Array.isArray(source?.ifoodMerchants)
    ? source.ifoodMerchants
    : [];

  const hasMerchantInList = merchants.some((merchant: any) => {
    const merchantId = String(merchant?.merchantId || "").trim();
    return Boolean(merchantId) && merchant?.enabled !== false;
  });

  return Boolean(legacyMerchant || hasMerchantInList);
};

const getIfoodClientAddress = (observation?: string): string | null => {
  if (!observation) {
    return null;
  }

  const match = observation.match(/(?:Endere[cç]o|End)\s*[:-]\s*([^\n|]+)/i);

  if (!match?.[1]) {
    return null;
  }

  const address = match[1].trim();

  if (!address || /^https?:\/\//i.test(address)) {
    return null;
  }

  return address;
};

const getIfoodClientLocationLink = (
  observation?: string,
  clientLocation?: string,
): string | null => {
  const normalizedClientLocation = String(clientLocation || "").trim();
  if (normalizedClientLocation) {
    return normalizedClientLocation;
  }

  if (!observation) {
    return null;
  }

  const match = observation.match(/Localização:\s*(https?:\/\/\S+)/i);

  if (!match?.[1]) {
    return null;
  }

  return match[1].trim();
};

const getGoogleMapsLinkFromAddress = (
  address?: string | null,
): string | null => {
  const normalizedAddress = String(address || "").trim();

  if (!normalizedAddress) {
    return null;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(normalizedAddress)}`;
};

function isDeliveryAssigned(report: Report) {
  return Boolean(
    report.motoboyId ||
      report.motoboyName ||
      report.motoboy ||
      [
        StatusDelivery.ONCOURSE,
        StatusDelivery.ARRIVED_AT_STORE,
        StatusDelivery.COLLECTED,
        StatusDelivery.ARRIVED_AT_DESTINATION,
        StatusDelivery.AWAITING_CODE,
      ].includes(report.status as StatusDelivery),
  );
}

function canCancelDelivery(report: Report, canManageAssignedDelivery: boolean) {
  return canManageAssignedDelivery || !isDeliveryAssigned(report);
}

function playMoneySound() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextClass) return;

    const audioContext = new AudioContextClass();

    const playTone = (
      frequency: number,
      startTime: number,
      duration: number,
    ) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, startTime);

      gainNode.gain.setValueAtTime(0.0001, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.25, startTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.start(startTime);
      oscillator.stop(startTime + duration);

      return oscillator;
    };

    const now = audioContext.currentTime;

    playTone(880, now, 0.12);
    playTone(1175, now + 0.12, 0.16);
    const finalTone = playTone(1568, now + 0.28, 0.18);

    finalTone.addEventListener(
      "ended",
      () => void audioContext.close().catch(() => {}),
      { once: true },
    );
  } catch (error) {
    console.warn("Som de ganho bloqueado ou indisponível", error);
  }
}

const DeliveryCard = memo(function DeliveryCard({
  report,
  statusFilter,
  permission,
  isCurrentUserMotoboy,
  selectedMotoboy,
  motoboys,
  motoboysLoadError,
  isUpdating,
  onSelectMotoboy,
  onSave,
  onCancel,
  onNextStep,
  onFinishFromIfood,
  onDelete,
  onDeliveryCodeChange,
  getButtonText,
  getHours,
  formatPhoneNumber,
  getIfoodOrderNumber,
  getClientWhatsappMessage,
  deliveryCode,
  previewObservation,
  shouldShowObservationPreview,
  canManageReleaseOrder,
  canManageAssignedDelivery,
  canFinishFromIfood,
}: DeliveryCardProps) {
  const getClientVisualStatus = (delivery: Report) => {
    if (delivery.ifoodClosedWithoutDelivery) return "Concluído no iFood — sem corrida Rappidex";
    if (delivery.status === StatusDelivery.FINISHED) return "Entrega finalizada";
    if (delivery.status === StatusDelivery.CANCELED) return "Entrega cancelada";
    if (delivery.ifoodOperationallyReleased) return "Código validado — aguardando conclusão do iFood";
    if (delivery.ifoodFinalizationPending) return "Aguardando confirmação do iFood";
    if (delivery.status === StatusDelivery.AWAITING_CODE) return "Chegou ao destino — aguardando código";
    if (delivery.status === StatusDelivery.ARRIVED_AT_DESTINATION) return "Motoboy chegou ao destino";
    if (delivery.collectedAt) return "Motoboy está a caminho do cliente";
    if (delivery.arrivedAtStoreAt && !delivery.collectedAt) {
      return "Motoboy chegou ao estabelecimento";
    }
    if (delivery.motoboyId && !delivery.arrivedAtStoreAt) {
      return "Motoboy indo até o estabelecimento";
    }
    return "Aguardando motoboy";
  };

  const getEstablishmentVisualStatus = (delivery: Report) => {
    if ([StatusDelivery.FINISHED,StatusDelivery.CANCELED,StatusDelivery.AWAITING_CODE,StatusDelivery.ARRIVED_AT_DESTINATION].includes(delivery.status as StatusDelivery)) return getClientVisualStatus(delivery);
    if (delivery.collectedAt) return "Pedido coletado pelo motoboy";
    if (delivery.arrivedAtStoreAt && !delivery.collectedAt) {
      return "Motoboy chegou no estabelecimento";
    }
    if (delivery.motoboyId && !delivery.arrivedAtStoreAt) {
      return "Motoboy indo até o estabelecimento";
    }
    return "Aguardando motoboy";
  };

  const isMenuFlowOrder = report.source === "MENU_FLOW" || Boolean(report.menuFlowOrderId);
  const isIfoodOrder = !isMenuFlowOrder && (
    Boolean(report.ifoodOrderId || report.isIfoodOrder) ||
    report.observation?.includes("Pedido iFood #") ||
    report.observation?.includes("Pedido iFood"));
  const ifoodOrderNumber =
    getIfoodOrderNumber(report.observation) ||
    (report as any).ifoodDisplayId ||
    (report as any).ifoodOrderId ||
    null;
  const rawOrderLocator = String((report as any).orderLocator || "").trim();
  const orderLocator =
    rawOrderLocator && rawOrderLocator !== ifoodOrderNumber
      ? rawOrderLocator
      : null;
  const ifoodClientLocationLink = isMenuFlowOrder
    ? menuFlowMapLink(report.addressMapsUrl, report.addressLatitude, report.addressLongitude)
    : report.addressMapsUrl || getIfoodClientLocationLink(report.observation, report.clientLocation);
  const ifoodClientAddress = isMenuFlowOrder
    ? report.clientAddress || report.clientLocation
    : report.clientAddress || getIfoodClientAddress(report.observation);
  const googleMapsAddressLink =
    getGoogleMapsLinkFromAddress(ifoodClientAddress);
  const ifoodMerchantName = String(report.ifoodMerchantName || "").trim();
  const ifoodMerchantLocation = String(
    report.ifoodMerchantLocation || "",
  ).trim();
  const ifoodMerchantId = String(report.ifoodMerchantId || "").trim();
  const nomeLojaCard = isIfoodOrder
    ? ifoodMerchantName || ifoodMerchantId || report.establishmentName
    : report.establishmentName;
  const localizacaoLojaCard = isIfoodOrder
    ? ifoodMerchantLocation
    : report.establishmentLocation;
  const motoboySelectId = `motoboy-${report.id}`;
  const shouldShowDeliveryCodeInput =
    isIfoodOrder &&
    (report.status === StatusDelivery.ARRIVED_AT_DESTINATION ||
      report.status === StatusDelivery.AWAITING_CODE);
  const isMotoboy = isCurrentUserMotoboy;

  const canMotoboyAdvanceDelivery =
    isMotoboy &&
    [
      StatusDelivery.PENDING,
      StatusDelivery.ONCOURSE,
      StatusDelivery.ARRIVED_AT_STORE,
      StatusDelivery.COLLECTED,
      StatusDelivery.ARRIVED_AT_DESTINATION,
      StatusDelivery.AWAITING_CODE,
    ].includes(report.status as StatusDelivery);

  const externalTerminal = isIfoodOrder && ['CON','CONCLUDED','CAN','CANCELLED','CANCELED'].includes(String(report.ifoodStatus || '').toUpperCase());
  const externalConcluded = isIfoodOrder && ['CON','CONCLUDED'].includes(String(report.ifoodStatus || '').toUpperCase());
  const canCloseWithoutDelivery = canFinishFromIfood && externalConcluded && !isDeliveryAssigned(report) &&
    [StatusDelivery.AWAITING_RELEASE,StatusDelivery.PENDING].includes(report.status as StatusDelivery) && report.isActive !== false;
  const canFinishAssignedIfood = canFinishFromIfood && isIfoodOrder && Boolean(report.motoboyId) && report.isActive !== false &&
    (report.status === StatusDelivery.AWAITING_CODE && !externalTerminal ||
      externalConcluded && ![StatusDelivery.FINISHED,StatusDelivery.CANCELED].includes(report.status as StatusDelivery));
  const canStoreOperate =
    !externalTerminal && canManageReleaseOrder &&
    (canManageAssignedDelivery || !isDeliveryAssigned(report));
  // Atribuição já salva em AGUARDANDO_LIBERACAO: o lojista pode apenas
  // liberar para o motoboy existente; seleção, troca e cancelamento ficam bloqueados.
  const canReleaseAssignedDelivery =
    canManageReleaseOrder &&
    report.status === StatusDelivery.AWAITING_RELEASE &&
    isDeliveryAssigned(report);
  const canContinueLocally = externalConcluded && isMotoboy &&
    Boolean(report.ifoodLocalNextStatus) && Boolean(selectedMotoboy) &&
    selectedMotoboy === report.motoboyId && report.isActive !== false &&
    !report.ifoodCancellationPending && !report.ifoodFinalizationPending && !report.ifoodOperationallyReleased;
  const canAdvanceDelivery = canContinueLocally || (
    !externalTerminal && !(isIfoodOrder && (report.ifoodOperationallyReleased || report.ifoodFinalizationPending || report.ifoodCancellationPending)) && (canStoreOperate || canReleaseAssignedDelivery || canMotoboyAdvanceDelivery));
  const canShowDeliveryCodeInput = canStoreOperate || isMotoboy;
  const canShowCancelButton = !externalTerminal && canCancelDelivery(
    report,
    canManageAssignedDelivery,
  );

  return (
    <Delivery
      isfree={report.status === StatusDelivery.PENDING}
      isIfood={isIfoodOrder}
    >
      <ContainerShopkeeper>
        <ContainerImagem>
          <ShopkeeperProfileImage src={report.establishmentImage} />
        </ContainerImagem>

        <ShopkeeperInfo>
          {isIfoodOrder && <IfoodStoreBadge>Loja iFood</IfoodStoreBadge>}
          {isIfoodOrder && !externalTerminal && report.ifoodCancellationPending && <p role="status" style={{color:'#b45309'}}>Cancelamento solicitado — aguardando confirmação do iFood.</p>}
          {isIfoodOrder && !externalTerminal && report.ifoodFinalizationPending && !['FINALIZADO','CANCELADO'].includes(report.status) && <p role="status" style={{color:'#b45309'}}>{report.ifoodOperationallyReleased ? "Código validado — motoboy liberado; confirmação final e repasse pendentes." : "Finalização solicitada — aguardando confirmação do iFood."}</p>}
          {!externalTerminal && isIfoodOrder && !isMotoboy && report.ifoodWorkflowActionState && !report.ifoodFinalizationPending && !report.ifoodCancellationPending && !['FINALIZADO','CANCELADO'].includes(report.status) && <p role="status" style={{color:'#b45309'}}>{report.ifoodWorkflowActionState === 'UNCERTAIN' ? (isMotoboy ? 'Recuperando sincronização com o iFood. Aguarde a atualização ou contate a Central se persistir.' : 'Sincronização iFood sem confirmação — verifique na conciliação.') : 'Sincronização com o iFood em andamento.'}</p>}
          {isMenuFlowOrder && <IfoodStoreBadge>Pedido Menu Flow</IfoodStoreBadge>}
          {externalConcluded && report.status !== StatusDelivery.FINISHED && report.status !== StatusDelivery.CANCELED && (
            <p role="status" style={{ color: "#fbbf24" }}>
              {canContinueLocally
                ? "O iFood já concluiu o pedido. Siga no Rappidex e confirme sem código só após entregar ao cliente."
                : report.ifoodLocalNextStatus
                  ? "Concluído no iFood. O motoboy ainda está registrando a entrega no Rappidex."
                  : "Concluído no iFood. Solicite conferência à Central."}
            </p>
          )}
          <p>{nomeLojaCard}</p>

          <Link
            href={getLinkToWhatsapp(
              report.establishmentPhone,
              messageTypes.motoboy,
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            {formatPhoneNumber(report.establishmentPhone)}{" "}
            <WhatsappLogo size={18} />
          </Link>

          {localizacaoLojaCard && (
            <Link
              href={localizacaoLojaCard}
              target="_blank"
              rel="noopener noreferrer"
            >
              <p>{isIfoodOrder ? "Abrir localização" : "Localização"}</p>{" "}
              <MapPin size={18} />
            </Link>
          )}
        </ShopkeeperInfo>
      </ContainerShopkeeper>

      {statusFilter !== StatusDelivery.PENDING && (
        <ContainerOrder>
          <SectionTitle>Informações rápidas</SectionTitle>

          <InfoSection>
            <InfoRow>
              <InfoLabel>Status</InfoLabel>
              <InfoValue>
                <ContainerStatus>
                  <Status type={report.status}>{report.ifoodClosedWithoutDelivery ? 'CONCLUÍDO NO IFOOD · SEM CORRIDA' : report.status}</Status>
                </ContainerStatus>
              </InfoValue>
            </InfoRow>

            <InfoRow>
              <InfoLabel>Andamento</InfoLabel>
              <InfoValue>
                {permission === UserType.SHOPKEEPER
                  ? getEstablishmentVisualStatus(report)
                  : getClientVisualStatus(report)}
              </InfoValue>
            </InfoRow>

            <InfoRow>
              <InfoLabel>Pagamento</InfoLabel>
              <InfoValue>{report.payment || "Não informado"}</InfoValue>
            </InfoRow>

            <InfoRow>
              <InfoLabel>Valor</InfoLabel>
              <InfoValue>R$ {report.value}</InfoValue>
            </InfoRow>

            <InfoRow>
              <InfoLabel>Pix</InfoLabel>
              <InfoValue>
                {report.establishmentPix || "Não informado"}
              </InfoValue>
            </InfoRow>

            <InfoRow>
              <InfoLabel>Bebida</InfoLabel>
              {(isIfoodOrder || isMenuFlowOrder) ? (
                <IfoodSodaWarning>
                  Confirmar bebida com o estabelecimento
                </IfoodSodaWarning>
              ) : (
                <InfoValue>{report.soda || "Não informado"}</InfoValue>
              )}
            </InfoRow>
          </InfoSection>
        </ContainerOrder>
      )}

      <ContainerInfo>
        <SectionTitle>Detalhes do pedido</SectionTitle>

        <InfoSection>
          <InfoRow>
            <InfoLabel>{isMenuFlowOrder ? "Pedido Menu Flow" : "Localizador"}</InfoLabel>
            <InfoValue>{isMenuFlowOrder ? (report.menuFlowOrderNumber ? `#${report.menuFlowOrderNumber.replace(/^#/, "")}` : "Não informado") : orderLocator || "Não informado"}</InfoValue>
          </InfoRow>

          {isIfoodOrder && (
            <>
              <InfoRow>
                <InfoLabel>Pedido iFood</InfoLabel>
                <InfoValue>{ifoodOrderNumber || "Não informado"}</InfoValue>
              </InfoRow>

              <InfoRow>
                <InfoLabel>Loja iFood</InfoLabel>
                <InfoValue>
                  {ifoodMerchantName || ifoodMerchantId || "Não informada"}
                </InfoValue>
              </InfoRow>
            </>
          )}

          <InfoRow>
            <InfoLabel>Cliente</InfoLabel>
            <InfoValue>{report.clientName || "Não informado"}</InfoValue>
          </InfoRow>

          {statusFilter !== StatusDelivery.PENDING && ifoodClientAddress && (
            <InfoRow>
              <InfoLabel>Endereço</InfoLabel>
              <InfoValue>{ifoodClientAddress}</InfoValue>
            </InfoRow>
          )}

          {statusFilter !== StatusDelivery.PENDING &&
            ifoodClientLocationLink && (
              <InfoRow>
                <InfoLabel>Mapa</InfoLabel>
                <InfoValue>
                  <Link
                    href={ifoodClientLocationLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <p>Ver no mapa</p> <MapPin size={18} />
                  </Link>
                </InfoValue>
              </InfoRow>
            )}

          {statusFilter !== StatusDelivery.PENDING &&
            !ifoodClientLocationLink &&
            googleMapsAddressLink && (
              <InfoRow>
                <InfoLabel>Mapa</InfoLabel>
                <InfoValue>
                  <Link
                    href={googleMapsAddressLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <p>{isMenuFlowOrder ? "Buscar endereço no mapa" : "Ver no mapa"}</p> <MapPin size={18} />
                  </Link>
                </InfoValue>
              </InfoRow>
            )}

          {statusFilter !== StatusDelivery.PENDING && (
            <InfoRow>
              <InfoLabel>WhatsApp</InfoLabel>
              <InfoValue>
                <Link
                  href={getLinkToWhatsapp(
                    report.clientPhone,
                    messageTypes.client,
                    getClientWhatsappMessage(report),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {formatPhoneNumber(report.clientPhone)}{" "}
                  <WhatsappLogo size={18} />
                </Link>
              </InfoValue>
            </InfoRow>
          )}
        </InfoSection>

        <InfoSection $variant="operational">
          <InfoRow>
            <InfoLabel>Criado</InfoLabel>
            <InfoValue>
              {report.createdAt ? getHours(report.createdAt) : "Não informado"}
            </InfoValue>
          </InfoRow>

          {getDeliveryStepTimes(report).map(({ label, time }) => (
            <InfoRow key={label}>
              <InfoLabel>{label}</InfoLabel>
              <InfoValue>{time}</InfoValue>
            </InfoRow>
          ))}

          <InfoRow>
            <InfoLabel>Motoboy</InfoLabel>
            <InfoValue>{report.motoboyName || "Não atribuído"}</InfoValue>
          </InfoRow>

          {statusFilter !== StatusDelivery.PENDING && (
            <InfoRow>
              <InfoLabel>WhatsApp</InfoLabel>
              <InfoValue>
                <Link
                  href={getLinkToWhatsapp(
                    report.motoboyPhone,
                    messageTypes.establishment,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {formatPhoneNumber(report.motoboyPhone)}{" "}
                  <WhatsappLogo size={18} />
                </Link>
              </InfoValue>
            </InfoRow>
          )}
        </InfoSection>
      </ContainerInfo>

      {(canStoreOperate || canCloseWithoutDelivery || canFinishAssignedIfood ||
        (!externalTerminal && shouldShowDeliveryCodeInput && canShowDeliveryCodeInput) ||
        canAdvanceDelivery ||
        (!externalTerminal && !isMotoboy && report.status === StatusDelivery.PENDING)) && (
        <OperationalPanel>
          <SectionTitle>Operação</SectionTitle>

          {canStoreOperate && (
            <SelectContainer>
              <label htmlFor={motoboySelectId}>Motoboy</label>
              <select
                id={motoboySelectId}
                disabled={isUpdating}
                value={selectedMotoboy}
                onChange={(e) => onSelectMotoboy(report.id, e.target.value)}
              >
                <option value="">Selecione o motoboy</option>
                {motoboys.length === 0 && (
                  <option value="" disabled>
                    {motoboysLoadError ? "Erro ao carregar motoboys" : "Nenhum motoboy cadastrado nesta cidade"}
                  </option>
                )}
                {motoboys.map((motoboy: Motoboy) => {
                  const isTransferCandidate = isIfoodOrder && Boolean(report.motoboyId) &&
                    report.status !== StatusDelivery.AWAITING_RELEASE && motoboy.id !== report.motoboyId;
                  const deliveryCity = String(report.establishmentCityId || '').trim();
                  const issue = isTransferCandidate ? (
                    deliveryCity && motoboy.cityId && deliveryCity !== motoboy.cityId
                      ? 'Outra cidade' : motoboy.assignmentIssue
                  ) : '';
                  return <option key={motoboy.id} value={motoboy.id} disabled={Boolean(issue)}>
                    {motoboy.name}{issue ? ` — ${issue}` : ''}
                  </option>;
                })}
              </select>
              {motoboysLoadError && <small role="alert">{motoboysLoadError}</small>}
            </SelectContainer>
          )}

          {isIfoodOrder && !externalTerminal && isMotoboy && canAdvanceDelivery && report.status === StatusDelivery.COLLECTED && (
            <p>Ao encontrar o cliente, toque em “Cheguei ao destino” para abrir o campo do código iFood.</p>
          )}
          {!externalTerminal && shouldShowDeliveryCodeInput && canShowDeliveryCodeInput && (
            <SelectContainer>
              <label htmlFor={`delivery-code-${report.id}`}>
                Código de entrega iFood
              </label>
              <input
                id={`delivery-code-${report.id}`}
                type="text"
                value={deliveryCode}
                disabled={isUpdating || report.ifoodFinalizationPending || report.ifoodCancellationPending}
                inputMode="numeric"
                placeholder="Digite o código informado pelo cliente"
                onChange={(e) =>
                  onDeliveryCodeChange(report.id, e.target.value)
                }
              />
            </SelectContainer>
          )}

          <OrderActions>
            {canStoreOperate &&
              report.status !== StatusDelivery.PENDING && (
                <>
                  <OrderButton typebutton={true} onClick={() => onSave(report)}>
                    Salvar
                  </OrderButton>
                  {canShowCancelButton && (
                    <OrderButton
                      typebutton={false}
                      onClick={() => onCancel(report)}
                    >
                      Cancelar
                    </OrderButton>
                  )}
                </>
              )}

            {canAdvanceDelivery && (
              <OrderButton
                as="button"
                type="button"
                disabled={isUpdating}
                typebutton={true}
                style={{ color: "#171717" }}
                onClick={() => onNextStep(report)}
              >
                {getButtonText(report.status, report)}
              </OrderButton>
            )}

            {(canCloseWithoutDelivery || canFinishAssignedIfood) && (
                <OrderButton
                  typebutton={true}
                  onClick={() => onFinishFromIfood(report)}
                >
                  {canCloseWithoutDelivery ? 'Encerrar sem entrega Rappidex (super admin)' : 'Finalizar no Rappidex (super admin)'}
                </OrderButton>
              )}

            {!isMotoboy &&
              report.status === StatusDelivery.PENDING &&
              canShowCancelButton && (
                <OrderButton
                  typebutton={false}
                  onClick={() => onDelete(report)}
                >
                  Apagar
                </OrderButton>
              )}
          </OrderActions>
        </OperationalPanel>
      )}

      {(report.status === StatusDelivery.ARRIVED_AT_DESTINATION ||
        report.status === StatusDelivery.AWAITING_CODE) &&
        shouldShowObservationPreview && (
          <ContainerInfo>
            <SectionTitle>Observação</SectionTitle>
            <p>
              <b>Observação do pedido:</b>{" "}
              {previewObservation || "Sem observação."}
            </p>
          </ContainerInfo>
        )}
    </Delivery>
  );
}, areDeliveryCardPropsEqual);

function areDeliveryCardPropsEqual(
  prev: DeliveryCardProps,
  next: DeliveryCardProps,
) {
  return (
    prev.report === next.report &&
    prev.statusFilter === next.statusFilter &&
    prev.permission === next.permission &&
    prev.isCurrentUserMotoboy === next.isCurrentUserMotoboy &&
    prev.selectedMotoboy === next.selectedMotoboy &&
    prev.deliveryCode === next.deliveryCode &&
    prev.motoboys === next.motoboys &&
    prev.motoboysLoadError === next.motoboysLoadError &&
    prev.isUpdating === next.isUpdating &&
    prev.canManageReleaseOrder === next.canManageReleaseOrder &&
    prev.canManageAssignedDelivery === next.canManageAssignedDelivery &&
    prev.canFinishFromIfood === next.canFinishFromIfood &&
    prev.previewObservation === next.previewObservation &&
    prev.shouldShowObservationPreview === next.shouldShowObservationPreview
  );
}

export function Dashboard() {
  const { token, permission } = useContext(DeliveryContext);

  const [status, setStatus] = useState<string>(`${StatusDelivery.PENDING}`);
  const [loading, setLoading] = useState<boolean>(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [deliveryPerformanceCounts, setDeliveryPerformanceCounts] =
    useState<DeliveryPerformancePeriods>({
      today: { count: 0, total: 0 },
      week: { count: 0, total: 0 },
    });
  const [performancePeriod, setPerformancePeriod] = useState<"week" | "today">(
    "week",
  );
  const [closedWeekSettlement, setClosedWeekSettlement] =
    useState<DeliveryPerformance>({ count: 0, total: 0 });
  const [cities, setCities] = useState<City[]>([]);
  const [motoboys, setMotoboys] = useState<Motoboy[]>([]);
  const [motoboysLoadError, setMotoboysLoadError] = useState("");
  const motoboysRequestIdRef = useRef(0);
  const motoboysPendingQueryRef = useRef<PendingQuery | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [assignedCount, setAssignedCount] = useState<number>(0);
  const [waitingReleaseCount, setWaitingReleaseCount] = useState<number>(0);
  const [adminFinancialCounts, setAdminFinancialCounts] =
    useState<AdminFinancialCounts>({
      totalEntregas: 0,
      valorAdminPorEntrega: 0,
      totalValorAdmin: 0,
      totalReceitaPlataforma: 0,
      totalRepasseMotoboys: 0,
      pendingFeeCount: 0,
      pendingPayoutCount: 0,
      cityId: null,
      cityName: null,
      createdIn: null,
      createdUntil: null,
    });
  const [updatingDeliveryIds, setUpdatingDeliveryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [confirmAction, setConfirmAction] = useState<{
    type: "cancel" | "delete";
    report: Report;
  } | null>(null);
  const [isCancelConfirmVisible, setIsCancelConfirmVisible] = useState(false);
  const [deliveryGain, setDeliveryGain] = useState<{
    id: number;
    value: number;
  } | null>(null);

  const [selectedMotoboyByReport, setSelectedMotoboyByReport] = useState<
    Record<string, string>
  >({});
  const [deliveryCodeByReport, setDeliveryCodeByReport] = useState<
    Record<string, string>
  >({});
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [isCurrentUserMotoboy, setIsCurrentUserMotoboy] = useState<boolean>(
    permission === UserType.MOTOBOY,
  );
  const [currentCityId, setCurrentCityId] = useState<string>("");
  const [currentAdminUserId, setCurrentAdminUserId] = useState<string>("");
  const [savingSelectedCity, setSavingSelectedCity] = useState(false);
  const [citySelectionError, setCitySelectionError] = useState("");
  const [canViewReleaseTab, setCanViewReleaseTab] = useState<boolean>(
    permission === UserType.ADMIN || permission === UserType.SUPERADMIN,
  );
  const [canManageReleaseOrder, setCanManageReleaseOrder] = useState<boolean>(
    permission === UserType.ADMIN || permission === UserType.SUPERADMIN,
  );
  const [isCurrentUserSuperAdmin, setIsCurrentUserSuperAdmin] =
    useState<boolean>(false);
  const [canManageAssignedDelivery, setCanManageAssignedDelivery] =
    useState<boolean>(
      permission === UserType.ADMIN || permission === UserType.SUPERADMIN,
    );
  const defaultAdminCounterRange = useMemo(() => getRappidexWeekYmdRange(), []);
  const [adminCounterDateRange, setAdminCounterDateRange] = useState(
    () => defaultAdminCounterRange,
  );
  const reloadTimeoutRef = useRef<number | null>(null);
  const refreshRequestIdRef = useRef(0);
  const didFirstLoadRef = useRef(false);
  const deliveryGainTimeoutRef = useRef<number | null>(null);
  const earningToastRef = useRef<HTMLDivElement | null>(null);

  const [observationModalDeliveryId, setObservationModalDeliveryId] = useState<
    string | null
  >(null);
  const [observationTextByDeliveryId, setObservationTextByDeliveryId] =
    useState<Record<string, string>>({});
  const [observationSavingId, setObservationSavingId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (deliveryGainTimeoutRef.current) {
        window.clearTimeout(deliveryGainTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!deliveryGain) return;

    const scrollAnimationFrame = window.requestAnimationFrame(() => {
      const earningToast = earningToastRef.current;

      if (!earningToast) return;

      const { top, bottom, left, right } = earningToast.getBoundingClientRect();
      const isToastVisible =
        top >= 0 &&
        bottom <= window.innerHeight &&
        left >= 0 &&
        right <= window.innerWidth;

      if (!isToastVisible) {
        earningToast.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    playMoneySound();

    return () => window.cancelAnimationFrame(scrollAnimationFrame);
  }, [deliveryGain]);

  useEffect(() => {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  }, [token]);

  function openObservationModal(deliveryId: string, initialText = "") {
    setObservationModalDeliveryId(deliveryId);
    setObservationTextByDeliveryId((state) => ({
      ...state,
      [deliveryId]: state[deliveryId] ?? initialText,
    }));
  }

  function closeObservationModal() {
    setObservationModalDeliveryId(null);
  }

  function clearObservationText(deliveryId: string) {
    setObservationTextByDeliveryId((state) => {
      const next = { ...state };
      delete next[deliveryId];
      return next;
    });
  }

  function getDateValue(date?: string) {
    if (!date) return 0;

    const parsed = new Date(date).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  const sortedReports = useMemo(() => {
    const sortedByCreatedAt = [...reports].sort(
      (a, b) => getDateValue(a.createdAt) - getDateValue(b.createdAt),
    );

    if (permission !== UserType.MOTOBOY) {
      return sortedByCreatedAt;
    }

    const statusPriority: Record<string, number> = {
      [StatusDelivery.ONCOURSE]: 0,
      [StatusDelivery.ARRIVED_AT_STORE]: 0,
      [StatusDelivery.COLLECTED]: 1,
      [StatusDelivery.ARRIVED_AT_DESTINATION]: 1,
      [StatusDelivery.AWAITING_CODE]: 1,
    };

    return sortedByCreatedAt.sort((a, b) => {
      const priorityA = statusPriority[a.status] ?? 99;
      const priorityB = statusPriority[b.status] ?? 99;

      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }

      return getDateValue(a.createdAt) - getDateValue(b.createdAt);
    });
  }, [permission, reports]);

  const statusFilterSet = useMemo(() => {
    return new Set(status.split(",").filter(Boolean));
  }, [status]);

  const selectedPerformance = deliveryPerformanceCounts[performancePeriod];
  const performancePeriodLabel =
    performancePeriod === "week" ? "na semana" : "hoje";
  const formattedPerformanceValue = useMemo(
    () =>
      selectedPerformance.total.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
    [selectedPerformance.total],
  );
  const formattedClosedWeekSettlementValue = useMemo(
    () =>
      closedWeekSettlement.total.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
    [closedWeekSettlement.total],
  );
  const hasClosedWeekSettlementValue =
    closedWeekSettlement.count > 0 || closedWeekSettlement.total > 0;
  const shouldShowClosedWeekSettlement =
    isCurrentUserMotoboy && isClosedWeekSettlementWaitingRepasseDay();
  const closedWeekSettlementMessage = getClosedWeekSettlementDisplayMessage(
    hasClosedWeekSettlementValue,
  );
  const isAdminDashboardUser =
    permission === UserType.ADMIN || permission === UserType.SUPERADMIN;
  const formattedAdminTotal = useMemo(
    () =>
      adminFinancialCounts.totalValorAdmin.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
    [adminFinancialCounts.totalValorAdmin],
  );

  const clientWhatsappMessageByCityId = useMemo(() => {
    const cityMessageMap = new Map<string, string>();

    cities.forEach((city) => {
      const cityId = String(city.id);
      const customMessage = city.clientWhatsappMessage?.trim();

      if (customMessage) {
        cityMessageMap.set(cityId, customMessage);
      }
    });

    return cityMessageMap;
  }, [cities]);

  function normalizeDeliveryResponse(payload: any): Report | null {
    if (!payload) return null;

    if (payload.data && typeof payload.data === "object") {
      return payload.data as Report;
    }

    return payload as Report;
  }

  function isAssignedDelivery(report?: Partial<Report> | null) {
    if (!report) return false;

    const statusValue = report.status;
    const isActiveDelivery = report.isActive !== false && !(isCurrentUserMotoboy && report.ifoodOperationallyReleased);
    const assignedStatuses: StatusDelivery[] = [
      StatusDelivery.ONCOURSE,
      StatusDelivery.ARRIVED_AT_STORE,
      StatusDelivery.COLLECTED,
      StatusDelivery.ARRIVED_AT_DESTINATION,
      StatusDelivery.AWAITING_CODE,
    ];

    return (
      isActiveDelivery &&
      Boolean(
        statusValue && assignedStatuses.includes(statusValue as StatusDelivery),
      )
    );
  }

  function getCountDelta(
    previousReport?: Partial<Report> | null,
    nextReport?: Partial<Report> | null,
  ): DeliveryCountsDelta {
    const previousStatus = previousReport?.status;
    const nextStatus = nextReport?.status;

    return {
      pending:
        (previousStatus === StatusDelivery.PENDING ? -1 : 0) +
        (nextStatus === StatusDelivery.PENDING ? 1 : 0),
      assigned:
        (isAssignedDelivery(previousReport) ? -1 : 0) +
        (isAssignedDelivery(nextReport) ? 1 : 0),
    };
  }

  function statusMatchesCurrentFilter(statusValue?: string) {
    if (!statusValue) return false;

    return statusFilterSet.has(statusValue);
  }

  function updateReportInListLocally(updatedReport: Report) {
    setReports((previousReports) => {
      const withUpdate = previousReports.map((item) =>
        item.id === updatedReport.id ? { ...item, ...updatedReport } : item,
      );

      if (!statusMatchesCurrentFilter(updatedReport.status) || (isCurrentUserMotoboy && updatedReport.ifoodOperationallyReleased)) {
        return withUpdate.filter((item) => item.id !== updatedReport.id);
      }

      return withUpdate;
    });
  }

  function startUpdatingDelivery(deliveryId: string) {
    setUpdatingDeliveryIds((state) => {
      if (state.has(deliveryId)) {
        return state;
      }

      const nextState = new Set(state);
      nextState.add(deliveryId);
      return nextState;
    });
  }

  function stopUpdatingDelivery(deliveryId: string) {
    setUpdatingDeliveryIds((state) => {
      if (!state.has(deliveryId)) {
        return state;
      }

      const nextState = new Set(state);
      nextState.delete(deliveryId);
      return nextState;
    });
  }

  function isDeliveryUpdating(deliveryId: string) {
    return updatingDeliveryIds.has(deliveryId);
  }

  function showDeliveryGain(report: Report) {
    if (!isCurrentUserMotoboy) return;

    if (deliveryGainTimeoutRef.current) {
      window.clearTimeout(deliveryGainTimeoutRef.current);
    }

    setDeliveryGain({
      id: Date.now(),
      value: getMotoboyDeliveryValue(report, cities),
    });

    deliveryGainTimeoutRef.current = window.setTimeout(() => {
      setDeliveryGain(null);
      deliveryGainTimeoutRef.current = null;
    }, 2800);
  }

  const refreshDashboard = useCallback(
    async (showLoader = false) => {
      const requestId = ++refreshRequestIdRef.current;

      if (showLoader) {
        setLoading(true);
      }

      try {
        const countsParams = new URLSearchParams();
        if (isCurrentUserSuperAdmin && currentCityId) {
          countsParams.set("cityId", currentCityId);
        }
        countsParams.set("createdIn", adminCounterDateRange.start);
        countsParams.set("createdUntil", adminCounterDateRange.end);

        const deliveryParams = new URLSearchParams({ status });
        if (isCurrentUserSuperAdmin && currentCityId) {
          deliveryParams.set("cityId", currentCityId);
        }

        const countsUrl = countsParams.toString()
          ? `/delivery/counts?${countsParams.toString()}`
          : "/delivery/counts";

        const [currentResponse, countsResponse] = await Promise.all([
          api.get(`/delivery?${deliveryParams.toString()}`),
          api.get(countsUrl),
        ]);

        if (requestId !== refreshRequestIdRef.current) {
          return;
        }

        const rawReports = Array.isArray(currentResponse.data?.data)
          ? currentResponse.data.data
          : [];
        const nextPendingCount = Number(countsResponse.data?.pending) || 0;
        const nextAssignedCount = Number(countsResponse.data?.assigned) || 0;
        const nextWaitingReleaseCount =
          Number(countsResponse.data?.waitingRelease) || 0;

        setReports(rawReports);
        setPendingCount(nextPendingCount);
        setAssignedCount(nextAssignedCount);
        setWaitingReleaseCount(nextWaitingReleaseCount);
        setAdminFinancialCounts({
          totalEntregas: Number(countsResponse.data?.totalEntregas) || 0,
          valorAdminPorEntrega:
            Number(countsResponse.data?.valorAdminPorEntrega) || 0,
          totalValorAdmin: Number(countsResponse.data?.totalValorAdmin) || 0,
          totalReceitaPlataforma: Number(countsResponse.data?.totalReceitaPlataforma) || 0,
          totalRepasseMotoboys: Number(countsResponse.data?.totalRepasseMotoboys) || 0,
          feeMode: countsResponse.data?.feeMode || 'fixed',
          pendingFeeCount: Number(countsResponse.data?.pendingFeeCount) || 0,
          pendingPayoutCount: Number(countsResponse.data?.pendingPayoutCount) || 0,
          cityId: countsResponse.data?.cityId ?? null,
          cityName: countsResponse.data?.cityName ?? null,
          createdIn:
            countsResponse.data?.createdIn ?? adminCounterDateRange.start,
          createdUntil:
            countsResponse.data?.createdUntil ?? adminCounterDateRange.end,
        });
      } catch (error: any) {
        if (requestId !== refreshRequestIdRef.current) {
          return;
        }

        alert(error.response?.data?.message || "Erro ao carregar pedidos.");
      } finally {
        if (showLoader && requestId === refreshRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [
      adminCounterDateRange.end,
      adminCounterDateRange.start,
      currentCityId,
      isCurrentUserSuperAdmin,
      status,
    ],
  );

  const getReportsFromCurrentMotoboy = useCallback(
    (rawReports: Report[]) => {
      return rawReports.filter((report) => {
        const assignedMotoboyId =
          report.motoboyId || report.motoboy?.id || report.motoboy?._id;

        return String(assignedMotoboyId) === String(currentUserId);
      });
    },
    [currentUserId],
  );

  const refreshDeliveryPerformance = useCallback(async () => {
    if (!isCurrentUserMotoboy || !currentUserId) {
      setDeliveryPerformanceCounts({
        today: { count: 0, total: 0 },
        week: { count: 0, total: 0 },
      });
      setClosedWeekSettlement({ count: 0, total: 0 });
      return;
    }

    try {
      const itemsPerPage = 500;
      const todayRange = getTodayYmdRange();
      const weekRange = getRappidexWeekYmdRange();
      const closedWeekRange = getLastClosedRappidexWeekYmdRange();

      const [todayResponse, weekResponse, closedWeekResponse] =
        await Promise.all([
          api.get(
            `/delivery?status=${StatusDelivery.FINISHED}&createdIn=${todayRange.start}&createdUntil=${todayRange.end}&itemsPerPage=${itemsPerPage}`,
          ),
          api.get(
            `/delivery?status=${StatusDelivery.FINISHED}&createdIn=${weekRange.start}&createdUntil=${weekRange.end}&itemsPerPage=${itemsPerPage}`,
          ),
          api.get(
            `/delivery?status=${StatusDelivery.FINISHED}&createdIn=${closedWeekRange.start}&createdUntil=${closedWeekRange.end}&itemsPerPage=${itemsPerPage}`,
          ),
        ]);

      const todayReports = getReportsFromCurrentMotoboy(
        Array.isArray(todayResponse.data?.data) ? todayResponse.data.data : [],
      );

      const weekReports = getReportsFromCurrentMotoboy(
        Array.isArray(weekResponse.data?.data) ? weekResponse.data.data : [],
      );

      const closedWeekReports = getReportsFromCurrentMotoboy(
        Array.isArray(closedWeekResponse.data?.data)
          ? closedWeekResponse.data.data
          : [],
      );

      setDeliveryPerformanceCounts({
        today: {
          count: todayReports.length,
          total: calculateReportsMotoboyTotal(todayReports, cities),
        },
        week: {
          count: weekReports.length,
          total: calculateReportsMotoboyTotal(weekReports, cities),
        },
      });
      setClosedWeekSettlement({
        count: closedWeekReports.length,
        total: calculateReportsMotoboyTotal(closedWeekReports, cities),
      });
    } catch (error) {
      console.error("Erro ao carregar desempenho do motoboy:", error);
    }
  }, [
    cities,
    currentUserId,
    getReportsFromCurrentMotoboy,
    isCurrentUserMotoboy,
  ]);

  const getCities = useCallback(async () => {
    try {
      const response = await api.get("/city");
      const rawData = Array.isArray(response.data?.data)
        ? response.data.data
        : Array.isArray(response.data)
          ? response.data
          : [];

      setCities(rawData as City[]);
    } catch (error) {
      console.error("Erro ao carregar cidades:", error);
    }
  }, []);

  const getMotoboys = useCallback(async (scheduled = false) => {
    const scope = JSON.stringify([currentCityId, permission, canManageReleaseOrder]);
    if (scheduled && isDuplicateScheduledQuery(motoboysPendingQueryRef.current, scope)) {
      return;
    }
    const requestId = ++motoboysRequestIdRef.current;
    if (!canManageReleaseOrder && permission !== UserType.MOTOBOY) {
      motoboysPendingQueryRef.current = null;
      setMotoboys([]);
      setMotoboysLoadError("");
      return;
    }

    motoboysPendingQueryRef.current = { requestId, scope };
    try {
      const motoboysRes = await api.get("/user/motoboys");
      // Descarta respostas atrasadas da cidade anterior após troca de cidade.
      if (requestId !== motoboysRequestIdRef.current) return;
      setMotoboys(Array.isArray(motoboysRes.data) ? motoboysRes.data : []);
      setMotoboysLoadError("");
    } catch (error: any) {
      if (requestId !== motoboysRequestIdRef.current) return;
      console.error("Erro ao carregar motoboys:", error);
      setMotoboys([]); // Não exibe motoboys da cidade anterior após erro.
      setMotoboysLoadError(
        error.response?.data?.message || "Não foi possível carregar os motoboys desta cidade.",
      );
    } finally {
      motoboysPendingQueryRef.current = clearCompletedQuery(motoboysPendingQueryRef.current, requestId);
    }
  }, [canManageReleaseOrder, permission, currentCityId]);

  const getMyself = useCallback(async () => {
    try {
      const response = await api.get("/user/myself");
      const currentUser = response.data?.data ?? response.data ?? {};

      setCurrentUserId(String(currentUser.id ?? ""));
      setCurrentAdminUserId(String(currentUser.id ?? ""));
      // Sempre recupera a cidade salva no perfil. É a mesma seleção da aba Cidades.
      setCurrentCityId(String(
        currentUser.cityId ?? currentUser.city?.id ?? currentUser.city?.cityId ?? "",
      ));

      const currentType = String(
        currentUser.type || permission || "",
      ).toLowerCase();
      const currentPermission = String(
        currentUser.permission || "",
      ).toLowerCase();

      const isAdminOrSuperadmin =
        currentType === UserType.ADMIN ||
        currentType === UserType.SUPERADMIN ||
        currentPermission === UserType.ADMIN ||
        currentPermission === UserType.SUPERADMIN;

      const isMotoboyUser =
        currentType === UserType.MOTOBOY ||
        currentPermission === UserType.MOTOBOY;

      setIsCurrentUserMotoboy(isMotoboyUser);

      const isShopkeeper =
        currentType === UserType.SHOPKEEPER ||
        currentType === UserType.SHOPKEEPERADMIN;

      const hasIfoodIntegration =
        Boolean(
          currentUser.useIfoodIntegration ||
          currentUser.ifoodEnabled ||
          currentUser.establishment?.useIfoodIntegration ||
          currentUser.establishment?.ifoodEnabled ||
          currentUser.selectedEstablishment?.useIfoodIntegration ||
          currentUser.selectedEstablishment?.ifoodEnabled ||
          currentUser.company?.useIfoodIntegration ||
          currentUser.company?.ifoodEnabled,
        ) &&
        (hasActiveIfoodMerchant(currentUser) ||
          hasActiveIfoodMerchant(currentUser.establishment) ||
          hasActiveIfoodMerchant(currentUser.selectedEstablishment) ||
          hasActiveIfoodMerchant(currentUser.company));

      const nextCanViewReleaseTab =
        isAdminOrSuperadmin || (isShopkeeper && hasIfoodIntegration);
      const nextCanManageReleaseOrder =
        isAdminOrSuperadmin || (isShopkeeper && hasIfoodIntegration);

      setCanViewReleaseTab(nextCanViewReleaseTab);
      setCanManageReleaseOrder(nextCanManageReleaseOrder);
      setIsCurrentUserSuperAdmin(currentType === UserType.SUPERADMIN);
      // Somente o tipo real do usuário, nunca a permissão secundária, autoriza
      // troca de motoboy e cancelamento após atribuição.
      setCanManageAssignedDelivery(
        currentType === UserType.ADMIN || currentType === UserType.SUPERADMIN,
      );
    } catch (error) {
      console.error("Erro ao carregar usuário atual:", error);
    }
  }, [permission]);

  async function handleAdminCityChange(nextCityId: string) {
    if (!isCurrentUserSuperAdmin || savingSelectedCity) return;
    if (nextCityId === currentCityId) return;

    // Não permite trocar para a cidade vazia ou para um ID que não está na lista.
    if (!nextCityId || !cities.some((city) => String(city.id) === nextCityId)) {
      setCitySelectionError("Selecione uma cidade cadastrada no Rappidex.");
      return;
    }
    if (!currentAdminUserId) {
      setCitySelectionError("Não foi possível identificar o administrador logado.");
      return;
    }

    setSavingSelectedCity(true);
    setCitySelectionError("");
    try {
      // Alteração persistente: equivale a clicar em Selecionar na aba Cidades.
      await saveAdminSelectedCity(currentAdminUserId, nextCityId);
      setMotoboys([]); // Lista anterior não pode permanecer na nova cidade.
      setMotoboysLoadError("");
      setCurrentCityId(nextCityId);
      // O efeito de refreshDashboard usa currentCityId para recarregar
      // entregas, contadores e financeiro. O socket também troca de cidade.
    } catch (error: any) {
      setCitySelectionError(
        error?.response?.data?.message ||
        error?.message ||
        "Não foi possível selecionar a cidade. Tente novamente.",
      );
    } finally {
      setSavingSelectedCity(false);
    }
  }

  async function handleConfirmObservation() {
    if (!observationModalDeliveryId) return;

    const deliveryId = observationModalDeliveryId;
    const finalText = (observationTextByDeliveryId[deliveryId] || "").trim();

    try {
      setObservationSavingId(deliveryId);

      const response = await api.put(`/delivery/${deliveryId}`, {
        destinationObservation: finalText || "Sem observação.",
        destinationObservationConfirmed: true,
      });

      const updatedReport = normalizeDeliveryResponse(response.data);

      if (updatedReport) {
        updateReportInListLocally(updatedReport);
      } else {
        await refreshDashboard(false);
      }

      closeObservationModal();
      clearObservationText(deliveryId);
    } catch (error: any) {
      alert(error.response?.data?.message || "Erro ao salvar observação.");
    } finally {
      setObservationSavingId(null);
    }
  }
  async function handlerNextStep(report: Report) {
    if (isDeliveryUpdating(report.id)) {
      return;
    }

    if (
      !isCurrentUserMotoboy &&
      !canManageAssignedDelivery &&
      isDeliveryAssigned(report) &&
      report.status !== StatusDelivery.AWAITING_RELEASE
    ) {
      alert("Entrega já atribuída: somente administradores podem alterá-la.");
      return;
    }

    const selectedMotoboy = getSelectedMotoboy(report)?.trim();

    let data: DeliveryUpdateData | null = null;
    let newStatus = "";

    if (report.status === StatusDelivery.AWAITING_RELEASE) {
      try {
        startUpdatingDelivery(report.id);
        await api.put(
          `/delivery/${report.id}/release`,
          // Depois de salvo, não reenviar seleção local: a API usa o motoboy
          // já registrado e impede qualquer tentativa de troca na liberação.
          isDeliveryAssigned(report)
            ? {}
            : selectedMotoboy
              ? { motoboyId: selectedMotoboy }
              : {},
        );
        await Promise.all([refreshDashboard(false), getMotoboys()]);
      } catch (error: any) {
        alert(error.response?.data?.message || "Erro ao liberar pedido.");
      } finally {
        stopUpdatingDelivery(report.id);
      }
      return;
    }

    if (report.status === StatusDelivery.PENDING) {
      if (!selectedMotoboy) {
        alert("Selecione o motoboy");
        return;
      }

      newStatus = StatusDelivery.ONCOURSE;
      data = {
        status: newStatus,
        motoboyId: selectedMotoboy,
      };
    } else if (report.status === StatusDelivery.ONCOURSE) {
      newStatus = StatusDelivery.ARRIVED_AT_STORE;
      data = {
        status: newStatus,
      };
    } else if (report.status === StatusDelivery.ARRIVED_AT_STORE) {
      newStatus = StatusDelivery.COLLECTED;
      data = {
        status: newStatus,
      };
    } else if (report.status === StatusDelivery.COLLECTED) {
      newStatus = StatusDelivery.ARRIVED_AT_DESTINATION;
      data = {
        status: newStatus,
      };
    } else if (
      report.status === StatusDelivery.ARRIVED_AT_DESTINATION ||
      report.status === StatusDelivery.AWAITING_CODE
    ) {
      if (!report.destinationObservationConfirmed) {
        openObservationModal(
          report.id,
          report.destinationObservation?.trim() || "",
        );
        return;
      }

      newStatus = StatusDelivery.FINISHED;

      if (report.ifoodLocalNextStatus === StatusDelivery.FINISHED) {
        if (!window.confirm("Você já entregou o pedido ao cliente? Esta confirmação encerra a corrida no Rappidex sem validar um código no iFood.")) return;
        data = { status: newStatus, ifoodLocalConfirmation: "ENTREGUE_AO_CLIENTE" };
      } else {
        // The server determines whether iFood requires a code.
        const isIfoodOrder = Boolean(report.ifoodOrderId || report.isIfoodOrder || report.observation?.includes("Pedido iFood"));
        data = { status: newStatus, deliveryCode: isIfoodOrder ? (deliveryCodeByReport[report.id] || "").trim() : "" };
      }
    }

    if (!data || !newStatus) {
      return;
    }

    try {
      startUpdatingDelivery(report.id);
      const response = await api.put(`/delivery/${report.id}`, data);
      const updatedReport = normalizeDeliveryResponse(response.data);

      if (!updatedReport) {
        await Promise.all([refreshDashboard(false), getMotoboys()]);
        if (newStatus === StatusDelivery.FINISHED) void refreshDeliveryPerformance();
        alert(`Solicitação avançada para o passo ${newStatus}`);
        return;
      }

      if (
        newStatus === StatusDelivery.ONCOURSE &&
        data.motoboyId &&
        updatedReport.motoboyId &&
        updatedReport.motoboyId !== data.motoboyId
      ) {
        await Promise.all([refreshDashboard(false), getMotoboys()]);
        alert("Essa entrega já foi atribuída por outro entregador.");
        return;
      }

      const delta = getCountDelta(report, {
        ...report,
        ...updatedReport,
        status: updatedReport.status || newStatus,
      });
      setPendingCount((state) => Math.max(0, state + delta.pending));
      setAssignedCount((state) => Math.max(0, state + delta.assigned));
      updateReportInListLocally(updatedReport);
      void getMotoboys();
      if (newStatus === StatusDelivery.FINISHED && updatedReport.status === StatusDelivery.FINISHED) {
        showDeliveryGain({ ...report, ...updatedReport });
        void refreshDeliveryPerformance();
      }
      if (updatedReport.status === StatusDelivery.FINISHED) {
        alert(data.ifoodLocalConfirmation ? "Entrega confirmada no Rappidex." : "Entrega finalizada com sucesso.");
      } else if (updatedReport.ifoodOperationallyReleased) {
        alert("Código validado! Você já pode realizar novas entregas. O repasse aguarda confirmação final do iFood.");
      } else if (updatedReport.ifoodFinalizationPending) {
        alert("Aguardando confirmação do iFood. Não é necessário reenviar o código.");
      } else if (!updatedReport.ifoodLocalNextStatus && updatedReport.status !== StatusDelivery.AWAITING_CODE) {
        alert(`Solicitação avançada para o passo ${updatedReport.status || newStatus}`);
      }
      setDeliveryCodeByReport((state) => {
        const nextState = { ...state };
        delete nextState[report.id];
        return nextState;
      });
    } catch (error: any) {
      const errorMessage = String(error.response?.data?.message || "Erro ao atualizar pedido.");
      const wasAssignedElsewhere = isCurrentUserMotoboy &&
        newStatus === StatusDelivery.ONCOURSE &&
        (/já (?:foi )?atribuíd/i.test(errorMessage) || /somente administradores podem trocar/i.test(errorMessage));
      alert(wasAssignedElsewhere
        ? "Essa entrega já foi atribuída por outro entregador."
        : errorMessage);
      if (wasAssignedElsewhere || report.isIfoodOrder || report.ifoodOrderId) {
        // Recarrega o painel: o pedido não deve permanecer entre as entregas livres.
        void refreshDashboard(false).catch((refreshError) =>
          console.error("Falha ao atualizar entregas livres:", refreshError),
        );
      }
    } finally {
      stopUpdatingDelivery(report.id);
    }
  }

  async function handlerFinishFromIfood(report: Report) {
    if (isDeliveryUpdating(report.id) || !isCurrentUserSuperAdmin) return;

    const withoutDelivery = !isDeliveryAssigned(report) && ['CON','CONCLUDED'].includes(String(report.ifoodStatus || '').toUpperCase()) &&
      [StatusDelivery.AWAITING_RELEASE,StatusDelivery.PENDING].includes(report.status as StatusDelivery);
    let reason = '';
    if (withoutDelivery) {
      if (!window.confirm('Confirme no Gestor iFood que o pedido está concluído e que NENHUM motoboy Rappidex realizou esta corrida. O registro será encerrado localmente, sem cobrança ou repasse da corrida e sem cancelar o pedido iFood.')) return;
      const entered = window.prompt('Motivo do encerramento (10 a 500 caracteres):');
      if (entered === null) return;
      reason = entered.trim();
      if (reason.length < 10 || reason.length > 500) {
        alert('Informe um motivo entre 10 e 500 caracteres.');
        return;
      }
    } else if (!window.confirm(
      `Finalizar o pedido iFood ${report.ifoodDisplayId || report.id} somente no Rappidex?\n\nConfirme ANTES no Gestor iFood que ele está concluído e que a corrida foi efetivamente realizada pelo motoboy atribuído. Esta ação NÃO consulta nem altera o iFood.`,
    )) return;

    try {
      startUpdatingDelivery(report.id);
      if (withoutDelivery) {
        await api.post(`/delivery/${report.id}/close-ifood-without-delivery`, {confirmed:true, reason});
      } else {
        await api.post(`/delivery/${report.id}/finish-from-ifood`);
      }
      await Promise.all([refreshDashboard(false), getMotoboys()]);
      void refreshDeliveryPerformance();
      alert(withoutDelivery ? 'Registro encerrado sem entrega Rappidex. Nenhuma alteração enviada ao iFood.' : 'Entrega finalizada somente no Rappidex. Nenhuma alteração enviada ao iFood.');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Não foi possível finalizar a entrega no Rappidex.');
    } finally {
      stopUpdatingDelivery(report.id);
    }
  }

  async function handlerSave(report: Report) {
    if (isDeliveryUpdating(report.id)) {
      return;
    }

    if (!canManageAssignedDelivery && isDeliveryAssigned(report)) {
      alert("Entrega já atribuída: somente administradores podem trocar o motoboy.");
      return;
    }

    const selectedMotoboy = getSelectedMotoboy(report)?.trim();

    if (!selectedMotoboy) {
      alert("Selecione o motoboy");
      return;
    }

    const isIfoodTransfer = !report.menuFlowOrderId && report.source !== 'MENU_FLOW' && Boolean(report.ifoodOrderId || report.isIfoodOrder || report.observation?.includes('Pedido iFood')) && Boolean(report.motoboyId) && report.motoboyId !== selectedMotoboy && report.status !== StatusDelivery.AWAITING_RELEASE;
    if (isIfoodTransfer && ['FINALIZADO','CANCELADO'].includes(report.status)) {
      alert('Não é possível trocar o entregador de um pedido encerrado.'); return;
    }
    if (isIfoodTransfer && (report.ifoodFinalizationPending || report.ifoodCancellationPending)) {
      alert('Aguarde a confirmação do cancelamento ou da finalização pelo iFood.'); return;
    }
    if (isIfoodTransfer && !window.confirm('Confirmar troca de motoboy? Se já houve coleta, confirme apenas se o pedido foi transferido fisicamente ao novo entregador. O andamento e os valores serão mantidos. A identidade registrada no iFood pode permanecer a original.')) return;
    try {
      startUpdatingDelivery(report.id);
      const response = await api.put(`/delivery/${report.id}`, {
        motoboyId: selectedMotoboy,
        ...(isIfoodTransfer && report.ifoodOrderId ? {ifoodHandoffConfirmation:'CONFIRMO_TRANSFERENCIA_FISICA_SE_COLETADO'} : {}),
      });

      const updatedReport = normalizeDeliveryResponse(response.data);

      if (updatedReport) {
        const normalizedReport = updatedReport;
        const delta = getCountDelta(report, { ...report, ...normalizedReport });
        setPendingCount((state) => Math.max(0, state + delta.pending));
        setAssignedCount((state) => Math.max(0, state + delta.assigned));
        updateReportInListLocally(normalizedReport);
        void getMotoboys();
      } else {
        await Promise.all([refreshDashboard(false), getMotoboys()]);
      }
      alert("Motoboy foi atualizado com sucesso.");
    } catch (error: any) {
      alert(error.response?.data?.message || "Erro ao salvar motoboy.");
    } finally {
      stopUpdatingDelivery(report.id);
    }
  }

  function openCancelConfirmation(report: Report) {
    if (isDeliveryUpdating(report.id)) {
      return;
    }
    if (!canCancelDelivery(report, canManageAssignedDelivery)) {
      alert("Entrega já atribuída: somente administradores podem cancelar.");
      return;
    }

    setConfirmAction({
      type: "cancel",
      report,
    });
    setIsCancelConfirmVisible(true);
  }

  function openDeleteConfirmation(report: Report) {
    if (isDeliveryUpdating(report.id)) {
      return;
    }
    if (!canCancelDelivery(report, canManageAssignedDelivery)) {
      alert("Entrega já atribuída: somente administradores podem cancelar.");
      return;
    }

    setConfirmAction({
      type: "delete",
      report,
    });
    setIsCancelConfirmVisible(true);
  }

  function closeCancelConfirmation() {
    if (confirmAction && isDeliveryUpdating(confirmAction.report.id)) {
      return;
    }

    setIsCancelConfirmVisible(false);
    setConfirmAction(null);
  }

  async function confirmCancelDelivery() {
    if (!confirmAction) return;

    const report = confirmAction.report;
    if (!canCancelDelivery(report, canManageAssignedDelivery)) return;

    try {
      startUpdatingDelivery(report.id);

      const response = await api.put(`/delivery/${report.id}`, {
        status: "CANCELADO",
      });
      const updated = normalizeDeliveryResponse(response.data);
      if (updated && updated.status !== StatusDelivery.CANCELED) {
        updateReportInListLocally(updated);
        alert("Cancelamento solicitado. Aguardando confirmação do iFood.");
        setIsCancelConfirmVisible(false);
        setConfirmAction(null);
        return;
      }

      const delta = getCountDelta(report, {
        ...report,
        status: StatusDelivery.CANCELED,
      });

      setPendingCount((state) => Math.max(0, state + delta.pending));
      setAssignedCount((state) => Math.max(0, state + delta.assigned));
      setReports((state) => state.filter((item) => item.id !== report.id));
      void getMotoboys();

      alert("O pedido foi cancelado com sucesso.");
      setIsCancelConfirmVisible(false);
      setConfirmAction(null);
    } catch (error: any) {
      alert(error.response?.data?.message || "Erro ao cancelar pedido.");
    } finally {
      stopUpdatingDelivery(report.id);
    }
  }

  async function confirmDeleteDelivery() {
    if (!confirmAction) return;

    const report = confirmAction.report;
    if (!canCancelDelivery(report, canManageAssignedDelivery)) return;

    if (isDeliveryUpdating(report.id)) {
      return;
    }

    try {
      startUpdatingDelivery(report.id);
      const response = await api.delete(`/delivery/${report.id}`);
      if (response.data?.pending === true || response.data?.data?.pending === true) {
        await refreshDashboard(false);
        alert("Cancelamento solicitado. Aguardando confirmação do iFood.");
        setIsCancelConfirmVisible(false);
        setConfirmAction(null);
        return;
      }

      const delta = getCountDelta(report, undefined);
      setPendingCount((state) => Math.max(0, state + delta.pending));
      setAssignedCount((state) => Math.max(0, state + delta.assigned));
      setReports((state) => state.filter((item) => item.id !== report.id));
      void getMotoboys();
      alert("Solicitação apagada com sucesso.");
      setIsCancelConfirmVisible(false);
      setConfirmAction(null);
    } catch (error: any) {
      alert(error.response?.data?.message || "Erro ao apagar pedido.");
    } finally {
      stopUpdatingDelivery(report.id);
    }
  }

  async function confirmDeliveryAction() {
    if (!confirmAction) return;

    if (confirmAction.type === "cancel") {
      await confirmCancelDelivery();
      return;
    }

    if (confirmAction.type === "delete") {
      await confirmDeleteDelivery();
    }
  }

  function getButtonText(currentStatus: string, report?: Report) {
    if (StatusDelivery.AWAITING_RELEASE === currentStatus) {
      return "Liberar produto";
    }
    if (StatusDelivery.PENDING === currentStatus) {
      return "Atribuir";
    }

    if (StatusDelivery.ONCOURSE === currentStatus) {
      return "Cheguei no estabelecimento";
    }

    if (StatusDelivery.ARRIVED_AT_STORE === currentStatus) {
      return "Coletar";
    }

    if (StatusDelivery.COLLECTED === currentStatus) {
      return "Cheguei ao destino";
    }

    if (
      StatusDelivery.ARRIVED_AT_DESTINATION === currentStatus ||
      StatusDelivery.AWAITING_CODE === currentStatus
    ) {
      if (!report?.destinationObservationConfirmed) {
        return report?.ifoodLocalNextStatus || report?.isIfoodOrder || report?.ifoodOrderId
          ? "Registrar observação para continuar" : "Observação";
      }

      if (report?.ifoodLocalNextStatus === StatusDelivery.FINISHED) return "Confirmar entrega no Rappidex";
      const isIfoodOrder =
        Boolean(report?.ifoodOrderId || report?.isIfoodOrder) ||
        report?.observation?.includes("Pedido iFood #") ||
        report?.observation?.includes("Pedido iFood");
      return isIfoodOrder && (deliveryCodeByReport[report?.id || ""]?.trim() || report?.status === StatusDelivery.AWAITING_CODE ||
        ["DDCR","DELIVERY_DROP_CODE_REQUESTED"].includes(report?.ifoodStatus || "")) ? "Confirmar código" : "Finalizar";
    }

    return "Avançar";
  }

  function formatPhoneNumber(phone: string) {
    const number = `+55${phone}`;
    const cleaned = String(number).replace(/\D/g, "");
    const match = cleaned.match(/^(\d{2})(\d{2})(\d{4}|\d{5})(\d{4})$/);

    if (match) {
      return ["(", match[2], ")", match[3], "-", match[4]].join("");
    }

    return "";
  }

  function getIfoodOrderNumber(observation?: string) {
    if (!observation) {
      return null;
    }

    const match = observation.match(
      /Pedido\s*(?:do\s*)?iFood(?:\s*(?:n[ºo°.]|n[uú]mero))?\s*[:#-]?\s*([A-Za-z0-9-]+)/i,
    );

    if (!match) {
      return null;
    }

    return match[1];
  }

  function getHours(date: string) {
    return date.split("T")[1].substring(0, 5);
  }

  function getSelectedMotoboy(report: Report) {
    if (isCurrentUserMotoboy) {
      return currentUserId || report.motoboyId || "";
    }

    return (
      selectedMotoboyByReport[report.id] ||
      report.motoboyId ||
      (motoboys.length === 1 ? motoboys[0].id : "")
    );
  }

  function getCancelDeliveryIdentifiers(report: Report) {
    const ifoodOrderNumber =
      getIfoodOrderNumber(report.observation) ||
      report.ifoodDisplayId ||
      report.ifoodOrderId;

    return [
      ifoodOrderNumber ? `Pedido iFood: ${ifoodOrderNumber}` : null,
      report.clientName ? `Cliente: ${report.clientName}` : null,
      report.establishmentName
        ? `Estabelecimento: ${report.establishmentName}`
        : null,
    ].filter((identifier): identifier is string => Boolean(identifier));
  }

  const handleSelectMotoboy = useCallback(
    (reportId: string, motoboyId: string) => {
      setSelectedMotoboyByReport((state) => ({
        ...state,
        [reportId]: motoboyId,
      }));
    },
    [],
  );

  const handleDeliveryCodeChange = useCallback(
    (reportId: string, value: string) => {
      setDeliveryCodeByReport((state) => ({
        ...state,
        [reportId]: value,
      }));
    },
    [],
  );

  const getClientWhatsappMessage = useCallback(
    (report: Report) => {
      if (!report.establishmentCityId) {
        return undefined;
      }

      return clientWhatsappMessageByCityId.get(
        String(report.establishmentCityId),
      );
    },
    [clientWhatsappMessageByCityId],
  );

  useEffect(() => {
    void refreshDashboard(true).finally(() => {
      didFirstLoadRef.current = true;
    });
  }, [refreshDashboard]);

  useEffect(() => {
    void getCities();
  }, [getCities]);

  useEffect(() => {
    void getMotoboys();
  }, [getMotoboys]);

  useEffect(() => {
    if (!canManageReleaseOrder && permission !== UserType.MOTOBOY) {
      return;
    }

    const motoboysPollingInterval = window.setInterval(() => {
      // Keep the 30s interval. Only skip a redundant GET that is already
      // in flight for the same scope; manual/socket refreshes are unchanged.
      void getMotoboys(true);
    }, 30000);

    return () => {
      window.clearInterval(motoboysPollingInterval);
    };
  }, [canManageReleaseOrder, getMotoboys, permission]);

  useEffect(() => {
    void getMyself();
  }, [getMyself]);

  useEffect(() => {
    void refreshDeliveryPerformance();
  }, [refreshDeliveryPerformance]);

  useEffect(() => {
    if (!canViewReleaseTab && status === StatusDelivery.AWAITING_RELEASE) {
      setStatus(StatusDelivery.PENDING);
    }
  }, [canViewReleaseTab, status]);

  useEffect(() => {
    if (!currentCityId) return;

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
    });

    const reloadDeliveries = () => {
      if (reloadTimeoutRef.current) {
        window.clearTimeout(reloadTimeoutRef.current);
      }

      reloadTimeoutRef.current = window.setTimeout(() => {
        void Promise.all([
          refreshDashboard(false),
          getMotoboys(),
          refreshDeliveryPerformance(),
        ]);
      }, 250);
    };

    socket.on("connect", () => {
      socket.emit("join-city", currentCityId);
    });

    socket.on("delivery:created", reloadDeliveries);
    socket.on("delivery:updated", reloadDeliveries);
    socket.on("delivery:deleted", reloadDeliveries);

    return () => {
      if (reloadTimeoutRef.current) {
        window.clearTimeout(reloadTimeoutRef.current);
      }

      socket.off("delivery:created", reloadDeliveries);
      socket.off("delivery:updated", reloadDeliveries);
      socket.off("delivery:deleted", reloadDeliveries);
      socket.disconnect();
    };
  }, [
    currentCityId,
    getMotoboys,
    refreshDashboard,
    refreshDeliveryPerformance,
  ]);

  const confirmationReport = confirmAction?.report || null;
  const isCancelingDelivery = Boolean(
    confirmationReport && isDeliveryUpdating(confirmationReport.id),
  );
  const cancelDeliveryIdentifiers = confirmationReport
    ? getCancelDeliveryIdentifiers(confirmationReport)
    : [];
  const isDeleteConfirmation = confirmAction?.type === "delete";
  const confirmationTitle = isDeleteConfirmation
    ? "Apagar pedido"
    : "Cancelar pedido";
  const confirmationDescription = isDeleteConfirmation
    ? "Tem certeza que deseja apagar este pedido?"
    : "Tem certeza que deseja cancelar este pedido?";
  const confirmationButtonText = isDeleteConfirmation
    ? "Sim, apagar pedido"
    : "Sim, cancelar pedido";

  return (
    <Container>
      {deliveryGain && (
        <DeliveryGainToast
          ref={earningToastRef}
          key={deliveryGain.id}
          role="status"
          aria-live="polite"
        >
          {formatMotoboyDeliveryGain(deliveryGain.value)}
        </DeliveryGainToast>
      )}

      <Modal
        open={isCancelConfirmVisible}
        onClose={closeCancelConfirmation}
        aria-labelledby="cancel-delivery-title"
        aria-describedby="cancel-delivery-description"
      >
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "min(90vw, 420px)",
            background: "#29292e",
            color: "#f4f4f5",
            borderRadius: "16px",
            padding: "24px",
            boxShadow: "0 24px 48px rgba(0, 0, 0, 0.35)",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <h2 id="cancel-delivery-title" style={{ margin: 0 }}>
            {confirmationTitle}
          </h2>

          <p
            id="cancel-delivery-description"
            style={{ margin: 0, lineHeight: 1.5 }}
          >
            {confirmationDescription}
          </p>

          {cancelDeliveryIdentifiers.length > 0 && (
            <div
              style={{
                background: "rgba(255, 255, 255, 0.06)",
                borderRadius: "12px",
                padding: "12px",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              {cancelDeliveryIdentifiers.map((identifier) => (
                <span key={identifier}>{identifier}</span>
              ))}
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              disabled={isCancelingDelivery}
              onClick={closeCancelConfirmation}
              style={{
                border: "1px solid #71717a",
                borderRadius: "8px",
                background: "transparent",
                color: "#f4f4f5",
                cursor: isCancelingDelivery ? "not-allowed" : "pointer",
                fontWeight: 700,
                padding: "12px 16px",
                opacity: isCancelingDelivery ? 0.7 : 1,
              }}
            >
              Voltar
            </button>
            <button
              type="button"
              disabled={isCancelingDelivery}
              onClick={() => {
                void confirmDeliveryAction();
              }}
              style={{
                border: 0,
                borderRadius: "8px",
                background: "#b91c1c",
                color: "#fff",
                cursor: isCancelingDelivery ? "not-allowed" : "pointer",
                fontWeight: 700,
                padding: "12px 16px",
                opacity: isCancelingDelivery ? 0.7 : 1,
              }}
            >
              {confirmationButtonText}
            </button>
          </div>
        </div>
      </Modal>

      <BaseModal
        isVisible={Boolean(observationModalDeliveryId)}
        handleClose={closeObservationModal}
        observation={
          observationModalDeliveryId
            ? observationTextByDeliveryId[observationModalDeliveryId] || ""
            : ""
        }
        isSaving={Boolean(
          observationModalDeliveryId &&
          observationSavingId === observationModalDeliveryId,
        )}
        onObservationChange={(text) => {
          if (!observationModalDeliveryId) return;
          setObservationTextByDeliveryId((state) => ({
            ...state,
            [observationModalDeliveryId]: text,
          }));
        }}
        onConfirmObservation={() => {
          void handleConfirmObservation();
        }}
      />

      {isAdminDashboardUser && (
        <AdminFinancialCard>
          <Money size={24} weight="duotone" aria-hidden="true" />
          <PerformanceMetrics>
            <PerformanceMetric>
              <span>Entregas concluídas</span>
              <PerformanceValue>{adminFinancialCounts.totalEntregas.toLocaleString("pt-BR")}</PerformanceValue>
            </PerformanceMetric>
            <PerformanceMetric>
              <span>Valor a receber{adminFinancialCounts.pendingFeeCount ? ' (parcial)' : ''}</span>
              <PerformanceValue>{formattedAdminTotal}</PerformanceValue>
            </PerformanceMetric>
            <PerformanceMetric>
              <span>Repasse aos motoboys{(adminFinancialCounts.pendingFeeCount || adminFinancialCounts.pendingPayoutCount) ? ' (parcial)' : ''}</span>
              <PerformanceValue>{moneyAmountDashboard(adminFinancialCounts.totalRepasseMotoboys || 0)}</PerformanceValue>
            </PerformanceMetric>
            <PerformanceMetric>
              <span>Saldo da administração{(adminFinancialCounts.pendingFeeCount || adminFinancialCounts.pendingPayoutCount) ? ' (parcial)' : ''}</span>
              <PerformanceValue>{moneyAmountDashboard(adminFinancialCounts.totalReceitaPlataforma || 0)}</PerformanceValue>
              <small>Após descontar os repasses previstos, antes de outras despesas.</small>
            </PerformanceMetric>
          </PerformanceMetrics>
          {Boolean(adminFinancialCounts.pendingFeeCount || adminFinancialCounts.pendingPayoutCount) && (
            <small role="status" style={{color:'#facc15',fontWeight:600}}>
              {Boolean(adminFinancialCounts.pendingFeeCount) && `${adminFinancialCounts.pendingFeeCount} entrega(s) com tarifa pendente. `}
              {Boolean(adminFinancialCounts.pendingPayoutCount) && `${adminFinancialCounts.pendingPayoutCount} entrega(s) sem repasse histórico definido. `}
              Os totais são parciais até a regularização.
            </small>
          )}
          <AdminFilters>
            <label>
              Início
              <AdminDateInput
                type="date"
                value={adminCounterDateRange.start}
                onChange={(event) =>
                  setAdminCounterDateRange((range) => ({
                    ...range,
                    start: event.target.value,
                  }))
                }
                aria-label="Data inicial do contador administrativo"
              />
            </label>
            <label>
              Fim
              <AdminDateInput
                type="date"
                value={adminCounterDateRange.end}
                onChange={(event) =>
                  setAdminCounterDateRange((range) => ({
                    ...range,
                    end: event.target.value,
                  }))
                }
                aria-label="Data final do contador administrativo"
              />
            </label>
            {isCurrentUserSuperAdmin && (
              <AdminCitySelect
                value={currentCityId}
                onChange={(event) => { void handleAdminCityChange(event.target.value); }}
                disabled={savingSelectedCity || !currentAdminUserId}
                aria-label="Selecionar cidade do administrador"
              >
                <option value="" disabled>Selecione a cidade</option>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </AdminCitySelect>
            )}
          </AdminFilters>
          {savingSelectedCity && <small role="status">Salvando cidade do administrador...</small>}
          {citySelectionError && (
            <small role="alert" style={{ color: "#facc15", fontWeight: 700 }}>
              {citySelectionError}
            </small>
          )}
        </AdminFinancialCard>
      )}

      {shouldShowClosedWeekSettlement && (
        <ClosedWeekSettlementCard aria-label="Valor a receber da semana fechada">
          <Money size={24} weight="duotone" aria-hidden="true" />
          <SettlementDetails>
            <span>Valor a receber</span>
            <PerformanceValue>
              {formattedClosedWeekSettlementValue}
            </PerformanceValue>
            <SettlementMessage>{closedWeekSettlementMessage}</SettlementMessage>
          </SettlementDetails>
        </ClosedWeekSettlementCard>
      )}

      {isCurrentUserMotoboy && (
        <PerformanceCard
          type="button"
          onClick={() =>
            setPerformancePeriod((currentPeriod) =>
              currentPeriod === "week" ? "today" : "week",
            )
          }
          aria-label={`Mostrar desempenho ${performancePeriod === "week" ? "de hoje" : "da semana"}`}
        >
          <ChartLineUp size={24} weight="duotone" aria-hidden="true" />
          <PerformanceMetrics>
            <PerformanceMetric>
              <span>Entregas {performancePeriodLabel}</span>
              <strong>{selectedPerformance.count}</strong>
            </PerformanceMetric>
            <PerformanceMetric>
              <span>Valor {performancePeriodLabel}</span>
              <PerformanceValue>{formattedPerformanceValue}</PerformanceValue>
            </PerformanceMetric>
          </PerformanceMetrics>
          <PerformanceHint>
            {performancePeriod === "week"
              ? "Semana de terça a segunda • Clique para ver hoje"
              : "Clique para ver a semana"}
          </PerformanceHint>
        </PerformanceCard>
      )}

      <ContainerButtons>
        {canViewReleaseTab && (
          <BaseButton
            typeReport={status === StatusDelivery.AWAITING_RELEASE}
            onClick={() => setStatus(StatusDelivery.AWAITING_RELEASE)}
          >
            Aguardando liberação
            <Flag>{waitingReleaseCount}</Flag>
          </BaseButton>
        )}

        <BaseButton
          typeReport={status === StatusDelivery.PENDING}
          onClick={() => setStatus(StatusDelivery.PENDING)}
        >
          Livres
          <Flag>{pendingCount}</Flag>
        </BaseButton>

        <BaseButton
          typeReport={
            status !== StatusDelivery.PENDING &&
            status !== StatusDelivery.AWAITING_RELEASE
          }
          onClick={() =>
            setStatus(
              `${StatusDelivery.ONCOURSE},${StatusDelivery.ARRIVED_AT_STORE},${StatusDelivery.COLLECTED},${StatusDelivery.ARRIVED_AT_DESTINATION},${StatusDelivery.AWAITING_CODE}`,
            )
          }
        >
          Atribuídos
          <Flag>{assignedCount}</Flag>
        </BaseButton>
      </ContainerButtons>

      <ContainerDeliveries>
        {loading ? (
          <ContainerLoading>
            <Loader size={40} biggestColor="green" smallestColor="gray" />
          </ContainerLoading>
        ) : (
          <>
            {sortedReports.map((report: Report) => (
              <DeliveryCard
                key={report.id}
                report={report}
                statusFilter={status}
                permission={permission}
                isCurrentUserMotoboy={isCurrentUserMotoboy}
                selectedMotoboy={getSelectedMotoboy(report)}
                motoboys={motoboys}
                motoboysLoadError={motoboysLoadError}
                isUpdating={isDeliveryUpdating(report.id)}
                onSelectMotoboy={handleSelectMotoboy}
                onSave={handlerSave}
                onCancel={openCancelConfirmation}
                onNextStep={handlerNextStep}
                onFinishFromIfood={handlerFinishFromIfood}
                onDelete={openDeleteConfirmation}
                onDeliveryCodeChange={handleDeliveryCodeChange}
                getButtonText={getButtonText}
                getHours={getHours}
                formatPhoneNumber={formatPhoneNumber}
                getIfoodOrderNumber={getIfoodOrderNumber}
                getClientWhatsappMessage={getClientWhatsappMessage}
                deliveryCode={deliveryCodeByReport[report.id] || ""}
                previewObservation={report.destinationObservation?.trim() || ""}
                shouldShowObservationPreview={Boolean(
                  report.destinationObservationConfirmed,
                )}
                canManageReleaseOrder={canManageReleaseOrder}
                canManageAssignedDelivery={canManageAssignedDelivery}
                canFinishFromIfood={isCurrentUserSuperAdmin}
              />
            ))}
          </>
        )}
      </ContainerDeliveries>
    </Container>
  );
}
