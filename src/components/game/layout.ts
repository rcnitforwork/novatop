/** ใช้ร่วมกันระหว่างหน้าจริงกับ skeleton เพื่อให้ตำแหน่งตรงกัน */
export const gameGridClass =
  "mt-6 md:mt-8 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-x-8 md:gap-y-12 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-x-12";

/** คอลัมน์ขวาสูงเท่าทั้งสองแถว สรุปรายการจึง sticky ได้ตลอดความยาวหน้า */
export const summaryColumnClass = "max-md:hidden md:col-start-2 md:row-span-2 md:row-start-1";
