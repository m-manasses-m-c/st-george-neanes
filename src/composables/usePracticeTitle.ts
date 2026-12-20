import { useTranslation } from 'i18next-vue';

// Lesson unit titles are stored as printed ("7.", "#3", "= #3"); this turns
// them into readable labels such as "Exercise 7" and "Example 3".
export function usePracticeTitle() {
  const { t } = useTranslation();

  return function practiceTitle(title: string) {
    if (/^\d+[.)]?$/.test(title)) {
      return t(($) => $.dialog.playbackSettings.exerciseNumber, {
        ns: 'dialog',
        number: parseInt(title),
      });
    }
    const example = title.match(/^(= )?#(\d+)$/);
    if (example) {
      return (
        (example[1] ?? '') +
        t(($) => $.dialog.playbackSettings.exampleNumber, {
          ns: 'dialog',
          number: Number(example[2]),
        })
      );
    }
    return title;
  };
}
