import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { KanbanCardView } from './KanbanCardView';
import type { CustomFieldDefinition } from '@boardly/shared-types';
import type { KanbanCard } from './types';

interface SortableCardProps {
  card: KanbanCard;
  customFieldDefinitions?: CustomFieldDefinition[];
  isDraggingActive: boolean;
  onClick: () => void;
}

export function SortableCard({
  card,
  customFieldDefinitions,
  isDraggingActive,
  onClick,
}: SortableCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: {
      type: 'card',
      card,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    // BoardView activates dragging with TouchSensor, but nothing set
    // `touch-action: none` on the draggable, so on a coarse pointer the browser
    // treated the gesture as a scroll and the card never picked up. dnd-kit's
    // `attributes` do not include this.
    touchAction: 'none',
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <KanbanCardView
        card={card}
        customFieldDefinitions={customFieldDefinitions}
        isDragging={isDragging}
        isDraggingActive={isDraggingActive}
        onClick={onClick}
      />
    </div>
  );
}
