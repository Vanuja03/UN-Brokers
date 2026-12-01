import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { PolicyRegister } from '../models/PolicyRegister.js';

const insurers: { name: string; branch: string }[] = [
  { name: 'Sri Lanka Insurance', branch: '' },
  { name: 'Fairfirst Insurance', branch: '' },
  { name: 'Continental Insurance', branch: '' },
  { name: 'HNB General Insurance', branch: '' },
  { name: 'LOLC General Insurance', branch: '' },
  { name: 'Allianz Insurance', branch: '' },
  { name: "People's Insurance", branch: '' },
  { name: 'Amana Takaful', branch: '' },
  { name: 'Sanasa General', branch: '' },
  { name: 'Orient Insurance', branch: '' },
  { name: 'MBSL Insurance', branch: '' },
  { name: 'Co-operative Insurance', branch: '' },
  { name: 'Ceylinco VIP', branch: 'MH' },
  { name: 'Ceylinco VIP', branch: 'BP' },
  { name: 'Ceylinco VIP', branch: 'MM' },
  { name: 'Ceylinco VIP', branch: 'BM' },
  { name: 'Ceylinco VIP', branch: 'MO' },
  { name: 'Ceylinco VIP', branch: 'HO' },
  { name: 'Ceylinco VIP', branch: 'WD' },
  { name: 'Ceylinco VIP', branch: 'PD' },
];

const products = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'] as const;
const statuses = ['new', 'ren', 'refund', 'additional'] as const;
const dates = [
  '2026-01-06', '2026-01-15', '2026-01-24', '2026-02-02', '2026-02-11', '2026-02-20', '2026-03-01', '2026-03-10', '2026-03-19', '2026-03-28', '2026-01-30', '2026-02-14', '2026-03-22',
  '2026-04-04', '2026-04-16', '2026-04-28', '2026-05-07', '2026-05-19', '2026-05-30', '2026-06-08', '2026-06-18', '2026-06-27', '2026-04-22', '2026-05-12', '2026-06-14',
  '2026-07-03', '2026-07-15', '2026-07-27', '2026-08-06', '2026-08-18', '2026-08-29', '2026-09-07', '2026-09-16', '2026-09-25', '2026-07-22', '2026-08-11', '2026-09-12',
  '2026-10-02', '2026-10-14', '2026-10-26', '2026-11-05', '2026-11-17', '2026-11-28', '2026-12-07', '2026-12-16', '2026-12-24', '2026-10-20', '2026-11-11', '2026-12-02', '2026-12-18',
];

function percent(amount: number, rate: number) {
  return Math.round((Math.round(amount * 100) * rate) / 100) / 100;
}

function day(value: string, plus = 0) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + plus);
  return date;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function sampleRows() {
  return dates.map((entry, index) => {
    const insurer = insurers[index % insurers.length];
    const product = products[index % products.length];
    const motor = product === 'Motor';
    const netRate = motor ? 13 : 15;
    const otherRate = motor ? 5 : 7.5;
    const premiumNet = 22000 + index * 900;
    const premiumRcc = index % 3 === 0 ? 1800 : 0;
    const premiumTc = index % 4 === 0 ? 750 : 0;
    const basicCommission = percent(premiumNet, netRate);
    const rccCommission = percent(premiumRcc, otherRate);
    const tcCommission = percent(premiumTc, otherRate);
    const received = index % 2 === 0;
    const number = pad(index + 1);
    return {
      entryDate: day(entry),
      riskDate: day(entry),
      renewalDate: day(entry, 365),
      debitNoteNo: `DN-TEST-${number}`,
      customerName: `Test Insured ${number}`,
      postalAddress: `${10 + index} Sample Lane, Colombo`,
      locationAddress: motor ? '' : `${index + 1} Sample Location, Colombo`,
      sumInsured: 1500000 + index * 80000,
      policyNumber: `UNB-TEST-${number}`,
      product,
      vehicleNumber: motor ? `WP TEST-${number}` : '',
      premiumNet,
      premiumRcc,
      premiumTc,
      premiumIncludingTax: premiumNet + premiumRcc + premiumTc + 1200,
      netCommissionRate: netRate,
      rccCommissionRate: otherRate,
      tcCommissionRate: otherRate,
      basicCommission,
      rccCommission,
      tcCommission,
      insuranceCompany: insurer.name,
      branch: insurer.branch,
      salesPerson: 'Sample Sales',
      agentCode: 'BR-TEST',
      special: statuses[index % statuses.length],
      telephone: `07710000${number}`,
      unSalesPerson: `UN-${number}`,
      commissionReference: received ? `NIC${number}TEST` : '',
      commissionReceivedDate: received ? day(entry, 12) : null,
      commissionReceived: received,
      receivedExCommission: received ? basicCommission : null,
      receivedRccCommission: received ? rccCommission : null,
      receivedTcCommission: received ? tcCommission : null,
      remarks: 'Sample row for report testing',
    };
  });
}

async function main() {
  await connectDb();
  const removed = await PolicyRegister.deleteMany({ policyNumber: /^UNB-TEST-/ });
  const rows = sampleRows();
  await PolicyRegister.insertMany(rows);
  console.log(`Removed ${removed.deletedCount} earlier sample policies. Added ${rows.length} sample policies.`);
  await mongoose.disconnect();
}

main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Sample policies could not be added.');
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
