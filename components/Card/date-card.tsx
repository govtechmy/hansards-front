import { useTranslation } from "@hooks/useTranslation";
import { cn } from "@lib/helpers";
import { format, isValid } from "date-fns";
import enGB from "date-fns/locale/en-GB/index.js";
import ms from "date-fns/locale/ms/index.js";

interface DateCardProps {
  className?: string;
  date: string;
  size: "sm" | "lg";
}

const DateCard = ({ className, date, size }: DateCardProps) => {
  const { i18n } = useTranslation();
  // Bulan ikut bahasa: Ogo/Dis bila Melayu, Aug/Dec bila English.
  const dateValue = date ? new Date(date) : new Date();
  const _date = isValid(dateValue)
    ? format(dateValue, "EEE MMM dd yyyy", {
        locale: i18n.language === "ms-MY" ? ms : enGB,
      }).split(" ")
    : ["", "N/A", ""];

  return (
    <>
      <div
        className={cn(
          "dark:bg-bg-black flex h-fit select-none flex-col justify-center rounded-md border border-otl-gray-200 bg-bg-white p-1.5 text-center shadow-button dark:border-zinc-600 max-sm:max-h-20",
          {
            "w-[50px] lg:w-[60px]": size == "sm",
            "w-[60px] lg:w-[80px]": size == "lg",
          },
          className
        )}
      >
        <span
          className={cn("uppercase text-txt-danger", {
            "text-[10px] leading-[14px] lg:text-xs": size == "sm",
            "text-xs lg:text-sm lg:font-medium": size == "lg",
          })}
        >
          {_date[1]}
        </span>
        <span
          className={cn("text-txt-black-900", {
            "text-[16px] font-medium leading-5 lg:text-xl lg:font-semibold":
              size == "sm",
            "text-xl font-semibold lg:text-[32px] lg:leading-tight":
              size == "lg",
          })}
        >
          {_date[2]}
        </span>
        <span
          className={cn("text-txt-black-500", {
            "text-[10px] leading-[14px] lg:text-xs": size == "sm",
            "text-xs lg:text-sm lg:font-medium": size == "lg",
          })}
        >
          {_date[3]}
        </span>
      </div>
    </>
  );
};

export default DateCard;
