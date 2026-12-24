import type { AppLanguage } from '../services/presentationPreferences';

const rows: Record<AppLanguage, readonly [string, string, string]> = {
  en: ['Service fee', 'Includes provider charges and any GetYourSats fee.', 'Fee unavailable'],
  hi: ['सेवा शुल्क', 'इसमें प्रदाता का शुल्क और लागू होने पर GetYourSats का शुल्क शामिल है।', 'शुल्क उपलब्ध नहीं'],
  es: ['Comisión de servicio', 'Incluye los cargos del proveedor y cualquier comisión de GetYourSats.', 'Comisión no disponible'],
  pt: ['Taxa de serviço', 'Inclui os encargos do fornecedor e qualquer taxa da GetYourSats.', 'Taxa indisponível'],
  ja: ['サービス手数料', '提供元の手数料と、適用される場合はGetYourSatsの手数料を含みます。', '手数料を取得できません'],
  th: ['ค่าบริการ', 'รวมค่าธรรมเนียมของผู้ให้บริการและค่าธรรมเนียม GetYourSats หากมี', 'ไม่สามารถแสดงค่าธรรมเนียมได้'],
  vi: ['Phí dịch vụ', 'Bao gồm phí nhà cung cấp và phí GetYourSats nếu có.', 'Không có thông tin phí'],
  ta: ['சேவைக் கட்டணம்', 'வழங்குநரின் கட்டணமும், பொருந்தினால் GetYourSats கட்டணமும் இதில் அடங்கும்.', 'கட்டண விவரம் கிடைக்கவில்லை'],
  ar: ['رسوم الخدمة', 'تشمل رسوم المزوّد وأي رسوم تفرضها GetYourSats.', 'الرسوم غير متاحة'],
  'zh-CN': ['服务费', '包含服务商费用及适用的GetYourSats费用。', '费用暂不可用'],
};

export function crossChainFeeCopy(language: AppLanguage) {
  const [serviceFee, generic, unavailable] = rows[language];
  // Display only. Breez includes any partner charge in the prepared quote.
  const included = import.meta.env.VITE_CONFIRMED_BREEZ_FEE_BPS === '25'
    ? confirmed[language] : generic;
  const [estimatedCost, includedServiceFee, networkFeeLimit, maximumDebit] = sendRows[language];
  return { serviceFee, included, unavailable, estimatedCost, includedServiceFee, networkFeeLimit, maximumDebit };
}

const sendRows: Record<AppLanguage, readonly [string, string, string, string]> = {
  en: ['Estimated conversion cost', 'Included service fee', 'Network fee limit', 'Maximum debit'],
  hi: ['अनुमानित रूपांतरण लागत', 'शामिल सेवा शुल्क', 'नेटवर्क शुल्क की सीमा', 'अधिकतम कटौती'],
  es: ['Coste estimado de conversión', 'Comisión de servicio incluida', 'Límite de comisión de red', 'Débito máximo'],
  pt: ['Custo estimado de conversão', 'Taxa de serviço incluída', 'Limite da taxa de rede', 'Débito máximo'],
  ja: ['換算コストの見積もり', '含まれるサービス手数料', 'ネットワーク手数料の上限', '最大引き落とし額'],
  th: ['ต้นทุนการแปลงโดยประมาณ', 'ค่าบริการที่รวมแล้ว', 'วงเงินค่าธรรมเนียมเครือข่าย', 'ยอดหักสูงสุด'],
  vi: ['Chi phí chuyển đổi ước tính', 'Phí dịch vụ đã bao gồm', 'Giới hạn phí mạng', 'Số tiền trừ tối đa'],
  ta: ['மதிப்பிடப்பட்ட மாற்றுச் செலவு', 'உள்ளடங்கிய சேவைக் கட்டணம்', 'நெட்வொர்க் கட்டண வரம்பு', 'அதிகபட்சப் பிடித்தம்'],
  ar: ['تكلفة التحويل المقدّرة', 'رسوم الخدمة المشمولة', 'الحد الأقصى لرسوم الشبكة', 'أقصى مبلغ يُخصم'],
  'zh-CN': ['预估兑换成本', '已包含的服务费', '网络费用上限', '最大扣款额'],
};

// The portal sets a rate per key. A quote does not identify partner eligibility.
const confirmed: Record<AppLanguage, string> = {
  en: 'Includes provider charges. Eligible routes include a 0.25% GetYourSats fee after provider fees. Other routes have no GetYourSats fee.',
  hi: 'प्रदाता का शुल्क शामिल है। केवल पात्र मार्गों पर प्रदाता का शुल्क काटने के बाद 0.25% GetYourSats शुल्क भी इसमें शामिल है।',
  es: 'Incluye los cargos del proveedor. Solo en rutas aptas se incluye un 0.25% para GetYourSats tras descontar esos cargos.',
  pt: 'Inclui as taxas do provedor. Só nas rotas elegíveis está incluída a taxa GetYourSats de 0.25% após descontar essas taxas.',
  ja: '提供元の手数料を含みます。対象ルートに限り、その手数料を差し引いた額の0.25%がGetYourSats手数料として含まれます。',
  th: 'รวมค่าบริการของผู้ให้บริการ เฉพาะเส้นทางที่เข้าเกณฑ์จะรวมค่าธรรมเนียม GetYourSats 0.25% คิดจากยอดหลังหักค่าบริการแล้ว',
  vi: 'Đã gồm phí nhà cung cấp. Chỉ các tuyến đủ điều kiện mới bao gồm phí GetYourSats 0.25% tính sau khi trừ phí nhà cung cấp.',
  ta: 'வழங்குநரின் கட்டணம் அடங்கும். தகுதியான வழிகளில் மட்டும் அதைக் கழித்த பின் 0.25% GetYourSats கட்டணமும் இதில் அடங்கும்.',
  ar: 'تشمل رسوم المزوّد. في المسارات المؤهلة فقط، تشمل أيضًا رسوم GetYourSats بنسبة 0.25% بعد خصم رسوم المزوّد.',
  'zh-CN': '已含服务商费用。仅符合条件的路径包含按扣除服务商费用后金额计算的 0.25% GetYourSats 费用。',
};
